-- Traer socios de otra aplicación.
begin;
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(36);

-- Administran 1 (box A) y 2 (box B); 3 entrena en A; 4 y 5 ya son atletas de A, 5 bloqueado.
truncate public.gyms, public.platform_admins cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.person(p_email text) returns text language sql security definer as $$
  select p.status || coalesce(' ' || string_agg(concat_ws(' ', m.plan_name, m.credits,
    m.ends_on - (now() at time zone 'Europe/Madrid')::date, case when m.paid then 'pagada' else 'debe' end), ', ') filter (where m.id is not null), '')
  from public.profiles p left join public.memberships m on m.profile_id = p.id
  where p.email = p_email and p.gym_id = pg_temp.id(5, 1) group by p.id;
$$;
create function pg_temp.day(n int) returns date language sql as $$ select (now() at time zone 'Europe/Madrid')::date + n; $$;
insert into auth.users (id, email, email_confirmed_at)
select pg_temp.id(1, n), 'u' || n || '@t.test', now() from generate_series(1, 6) n;
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'A', 'box-a'), (pg_temp.id(5, 2), 'B', 'box-b');
insert into profiles (id, user_id, gym_id, email, full_name, role, status)
select pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, case n when 2 then 2 else 1 end), 'u' || n || '@t.test', 'Persona ' || n,
  (array['admin', 'admin', 'coach', 'athlete', 'athlete'])[n]::member_role, case n when 5 then 'blocked' else 'active' end::member_status
from generate_series(1, 5) n;
insert into plans (gym_id, id, name, kind, weekly_limit, credits, valid_days, price_cents) values
  (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Libre', 'monthly', null, null, null, 5000),
  (pg_temp.id(5, 1), pg_temp.id(4, 2), 'Bono', 'pack', null, 10, 90, 8000),
  (pg_temp.id(5, 1), pg_temp.id(4, 4), 'Doce al mes', 'monthly', null, 12, null, 6500),
  (pg_temp.id(5, 2), pg_temp.id(4, 3), 'De B', 'monthly', null, null, null, 5000);

set local role authenticated;
select pg_temp.login(3);
select throws_ok($$select import_members(pg_temp.id(5, 1), '[]')$$, 'not_allowed', 'quien entrena no importa');
select pg_temp.login(1);
select throws_ok($$select import_members(pg_temp.id(5, 2), '[]')$$, 'not_allowed', 'ni en otro box');
select throws_ok(format($$select import_members(pg_temp.id(5, 1), '[{"email":"x@t.test","full_name":"X","plan_id":"%s","ends_on":"2030-01-01"}]')$$,
  pg_temp.id(4, 3)), 'plan_not_found', 'ni con la tarifa de otro box');
select throws_ok($$select import_members(pg_temp.id(5, 1), '[{"email":"nada","full_name":"X"}]')$$, '23514', null, 'el correo tiene que serlo');
select throws_ok($$select import_members(pg_temp.id(5, 1), (select jsonb_agg('{}'::jsonb) from generate_series(1, 5001)))$$, 'import_too_big', 'con un tope');

create temp table file as select jsonb_build_array(
  jsonb_build_object('email', ' Nueva@T.test ', 'full_name', 'Nueva Uno', 'phone', '600', 'plan_id', pg_temp.id(4, 1), 'ends_on', pg_temp.day(12)),
  jsonb_build_object('email', 'bono@t.test', 'full_name', 'Con Bono', 'plan_id', pg_temp.id(4, 2), 'ends_on', pg_temp.day(30), 'credits', 4, 'paid', false),
  jsonb_build_object('email', 'gastado@t.test', 'full_name', 'Sin Clases', 'plan_id', pg_temp.id(4, 2), 'ends_on', pg_temp.day(30), 'credits', 0),
  jsonb_build_object('email', 'caducada@t.test', 'full_name', 'Caducada', 'plan_id', pg_temp.id(4, 1), 'ends_on', pg_temp.day(-1)),
  jsonb_build_object('email', 'u4@t.test', 'full_name', 'Otro nombre', 'phone', '611', 'plan_id', pg_temp.id(4, 1), 'ends_on', pg_temp.day(5)),
  jsonb_build_object('email', 'u5@t.test', 'full_name', 'Bloqueado', 'plan_id', pg_temp.id(4, 1), 'ends_on', pg_temp.day(5)),
  jsonb_build_object('email', 'u6@t.test', 'full_name', 'Con cuenta')) as rows;
select results_eq($$select * from import_members(pg_temp.id(5, 1), (select rows from file))$$, 'values (5, 1, 1)', 'dice cuántos esperan, estaban y siguen bloqueados');
select is(pg_temp.person('u4@t.test'), 'active Libre 5 pagada', 'a quien ya estaba le pone la tarifa');
select is((select full_name || phone from profiles where email = 'u4@t.test'), 'Persona 4611', 'y conserva el nombre que eligió');
select is(pg_temp.person('u5@t.test'), 'blocked', 'el bloqueo se respeta');
select is_empty($$select * from member_imports where email = 'u5@t.test'$$, 'y no queda esperando');
select results_eq($$select * from import_members(pg_temp.id(5, 1), (select rows from file))$$, 'values (5, 1, 1)', 'repetirla da lo mismo');
select is(pg_temp.person('u4@t.test'), 'active Libre 5 pagada', 'sin duplicar la tarifa');
select is((select count(*)::int from member_imports), 5, 'ni a quien espera');

-- Nadie más lo ve.
select pg_temp.login(3);
select is_empty('select * from member_imports', 'quien entrena no ve lo importado');
select pg_temp.login(2);
select is_empty('select * from member_imports', 'ni otro box');
delete from member_imports;
select throws_ok($$insert into member_imports (gym_id, email, full_name) values (pg_temp.id(5, 2), 'x@t.test', 'X')$$, '42501', null, 'solo se escribe con la función');
select pg_temp.login(1);
select is((select count(*)::int from member_imports), 5, 'ni otro box lo borra');

-- Registro nuevo: solo entra quien demuestra que el correo es suyo.
create function pg_temp.login_by(n int, p_method text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', p_method)))::text, true);
$$;
reset role;
insert into private.push_devices (token, user_id) values ('ExponentPushToken[admin]', pg_temp.id(1, 1));
insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.id(1, 7), 'nueva@t.test', '{"gym_code":"box-a","full_name":"Nueva"}');
select is(pg_temp.person('nueva@t.test'), 'pending', 'sin confirmar el correo espera');
select is((select count(*)::int from private.push_queue), 0, 'sin avisar de un alta que se acepta sola');
update auth.users set email_confirmed_at = now() where id = pg_temp.id(1, 7);
select is(pg_temp.person('nueva@t.test'), 'pending', 'confirmarlo no basta: la cuenta la pudo crear otra persona');
set local role authenticated;
select pg_temp.login_by(7, 'password');
select throws_ok('select claim_email()', 'not_allowed', 'ni entrar con contraseña');
select pg_temp.login_by(7, 'otp');
select claim_email();
reset role;
select is(pg_temp.person('nueva@t.test'), 'active Libre 12 pagada', 'con el enlace del correo entra, con su tarifa');
select is((select phone from profiles where email = 'nueva@t.test'), '600', 'y su teléfono');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select pg_temp.id(1, 7 + row_number() over ()::int), e, now(), '{"gym_code":"box-a"}' from unnest(array['bono@t.test', 'gastado@t.test']) e;
select is(pg_temp.person('bono@t.test'), 'pending', 'donde no se confirman los correos, espera como cualquiera');
select is((select count(*)::int from private.push_queue), 2, 'y se avisa a la administración');
set local role authenticated;
select pg_temp.login(1);
select update_member((select id from profiles where email = e), 'athlete', 'active') from unnest(array['bono@t.test', 'gastado@t.test']) e;
reset role;
select is(pg_temp.person('bono@t.test'), 'active Bono 4 30 debe', 'al aceptarla se le pone lo importado, con las clases que quedaban');
select is(pg_temp.person('gastado@t.test'), 'active', 'un bono gastado no se crea');

-- Con una cuenta de antes, y en el box que toca.
set local role authenticated;
select pg_temp.login(6);
select join_gym('box-b');
select is((select status::text from profiles where gym_id = pg_temp.id(5, 2) and user_id = auth.uid()), 'pending', 'en otro box espera como cualquiera');
select join_gym('box-a');
select is(pg_temp.person('u6@t.test'), 'pending', 'una cuenta que nunca ha entrado por su correo, también');
select pg_temp.login_by(6, 'otp');
select claim_email();
select is(pg_temp.person('u6@t.test'), 'active', 'en el suyo entra al demostrarlo');

-- Lo que queda se puede borrar; con el tiempo, se borra solo.
select pg_temp.login(1);
select is((select string_agg(email, ',') from member_imports), 'caducada@t.test', 'queda quien no se ha registrado');
delete from member_imports;
select is_empty('select * from member_imports', 'y la administración lo puede borrar');
reset role;
select is((select status::text from profiles where gym_id = pg_temp.id(5, 2) and user_id = pg_temp.id(1, 6)), 'pending', 'y sigue esperando donde no lo importaron');
insert into gyms (id, name, code) values (pg_temp.id(5, 3), 'C', 'box-c');
insert into member_imports (gym_id, email, full_name) values (pg_temp.id(5, 3), 'u6@t.test', 'Seis');
select pg_temp.login(6);
select join_gym('box-c');
select is((select status::text from profiles where gym_id = pg_temp.id(5, 3) and user_id = pg_temp.id(1, 6)), 'active', 'quien ya lo demostró entra directamente en el siguiente');
select set_config('request.jwt.claims', null, true);
delete from memberships where profile_id = pg_temp.id(2, 4);
insert into member_imports (gym_id, email, full_name, plan_id, ends_on, credits)
values (pg_temp.id(5, 1), 'u4@t.test', 'Cuatro', pg_temp.id(4, 4), pg_temp.day(9), 5);
select private.claim_import(pg_temp.id(2, 4));
select is(pg_temp.person('u4@t.test'), 'active Doce al mes 5 9 pagada', 'una mensualidad conserva las clases que le quedan del mes');
select is((select count(*)::int from cron.job where jobname = 'clean-member-imports'), 1, 'hay una limpieza programada');

select * from finish();
rollback;
