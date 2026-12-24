-- Invitar a un socio con un enlace de un solo uso.
begin;
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(45);

-- Administran 1 (box A) y 2 (box B); 3 entrena en A; 4 está bloqueado y 5 por aceptar en A; 6 y 7 solo tienen cuenta.
truncate public.gyms, public.platform_admins cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int, p_method text default 'password') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', p_method)))::text, true);
$$;
create function pg_temp.person(n int, p_gym int default 1) returns text language sql security definer as $$
  select role || ' ' || status from public.profiles where user_id = pg_temp.id(1, n) and gym_id = pg_temp.id(5, p_gym);
$$;
insert into auth.users (id, email, email_confirmed_at)
select pg_temp.id(1, n), 'u' || n || '@t.test', now() from generate_series(1, 7) n;
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'A', 'box-a'), (pg_temp.id(5, 2), 'B', 'box-b');
insert into profiles (id, user_id, gym_id, email, full_name, role, status)
select pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, case n when 2 then 2 else 1 end), 'u' || n || '@t.test', 'Persona ' || n,
  (array['admin', 'admin', 'coach', 'athlete', 'athlete'])[n]::member_role, (array['active', 'active', 'active', 'blocked', 'pending'])[n]::member_status
from generate_series(1, 5) n;
insert into platform_admins values (pg_temp.id(1, 7));

set local role authenticated;
select pg_temp.login(3);
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'x@t.test')$$, 'not_allowed', 'quien entrena no invita');
select pg_temp.login(2);
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'x@t.test')$$, 'not_allowed', 'ni quien administra otro box');
select pg_temp.login(1);
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'nada')$$, '23514', null, 'el correo tiene que serlo');
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'U3@t.test')$$, 'already_in_gym', 'ni a quien ya está');
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'u4@t.test')$$, 'already_in_gym', 'ni a quien tiene el acceso bloqueado');
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'u5@t.test')$$, 'already_in_gym', 'ni a quien ya pidió el alta');

create temp table link (who text, token text);
insert into link values ('vieja', invite_member(pg_temp.id(5, 1), 'nueva@t.test'));
insert into link values ('nueva', invite_member(pg_temp.id(5, 1), ' Nueva@T.test ')), ('sin', invite_member(pg_temp.id(5, 1), 'sin@t.test')),
  ('u6', invite_member(pg_temp.id(5, 1), 'u6@t.test')), ('retirada', invite_member(pg_temp.id(5, 1), 'retirada@t.test')),
  ('caducada', invite_member(pg_temp.id(5, 1), 'caducada@t.test'));
create function pg_temp.token(p_who text) returns text language sql security definer as $$ select token from link where who = p_who; $$;
select is((select count(*)::int from member_invites), 5, 'repetir un correo no crea otra invitación');
select throws_ok('select token_hash from member_invites', '42501', null, 'la huella del enlace no se puede leer');
select throws_ok($$update member_invites set email = 'otro@t.test'$$, '42501', null, 'ni se cambia una invitación');
delete from member_invites where email = 'retirada@t.test';

-- Nadie más las ve.
select pg_temp.login(3);
select is_empty('select id from member_invites', 'quien entrena no ve las invitaciones');
select pg_temp.login(2);
select is_empty('select id from member_invites', 'ni otro box');
delete from member_invites where email = 'sin@t.test';
select pg_temp.login(7);
select is_empty('select id from member_invites', 'ni quien lleva la plataforma');
select is((select array_agg(invited) from (select unnest(invited) as invited from list_gyms()) i), null, 'que tampoco las encuentra entre las suyas');

-- Lo que enseña el enlace, sin haber entrado.
reset role;
update member_invites set expires_at = now() where email = 'caducada@t.test';
set local role anon;
select set_config('request.jwt.claims', null, true);
select is((select concat_ws(' ', gym_name, email, role) from get_invite(pg_temp.token('nueva'))), 'A nueva@t.test athlete', 'dice a qué centro y para quién');
select is_empty($$select * from get_invite(pg_temp.token('vieja'))$$, 'el enlace anterior deja de servir al pedir otro');
select is_empty($$select * from get_invite(pg_temp.token('retirada'))$$, 'y el retirado');
select is_empty($$select * from get_invite(pg_temp.token('caducada'))$$, 'y el caducado');
select throws_ok($$select accept_invite(pg_temp.token('nueva'))$$, '42501', null, 'sin cuenta no se acepta');

-- Cuenta nueva desde el enlace.
reset role;
insert into private.push_devices (token, user_id) values ('ExponentPushToken[admin]', pg_temp.id(1, 1));
insert into auth.users (id, email, raw_user_meta_data)
select pg_temp.id(1, 8), 'otro@t.test', jsonb_build_object('invite', pg_temp.token('nueva'));
update auth.users set email_confirmed_at = now() where id = pg_temp.id(1, 8);
select is(pg_temp.person(8), null, 'con otro correo no entra');
insert into auth.users (id, email, raw_user_meta_data)
select pg_temp.id(1, 9), 'nueva@t.test', jsonb_build_object('invite', pg_temp.token('nueva'), 'full_name', 'Nueva');
select is(pg_temp.person(9), null, 'sin confirmar el correo, todavía no');
update auth.users set email_confirmed_at = now() where id = pg_temp.id(1, 9);
select is(pg_temp.person(9), 'athlete active', 'al confirmarlo entra, sin que nadie la acepte');
select is_empty($$select * from get_invite(pg_temp.token('nueva'))$$, 'y el enlace queda gastado');
select is((select count(*)::int from private.push_queue), 0, 'sin avisar de un alta por aceptar');
delete from auth.users where id = pg_temp.id(1, 8);
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select pg_temp.id(1, 8), 'sin@t.test', now(), jsonb_build_object('invite', pg_temp.token('sin'));
select is(pg_temp.person(8), 'athlete active', 'donde no se confirman los correos, entra al crear la cuenta');

-- Con una cuenta que ya existía.
set local role authenticated;
select pg_temp.login(9);
select throws_ok($$select accept_invite(pg_temp.token('u6'))$$, 'invite_other_email', 'el enlace no sirve con otra cuenta');
select pg_temp.login(6, 'otp');
select throws_ok($$select accept_invite(pg_temp.token('u6'))$$, 'password_needed', 'ni sin contraseña si no ha demostrado que el correo es suyo');
select claim_email();
select is(accept_invite(pg_temp.token('u6')), pg_temp.id(5, 1), 'si lo ha demostrado, acepta');
select is(pg_temp.person(6), 'athlete active', 'y entra');
select throws_ok($$select accept_invite(pg_temp.token('u6'))$$, 'invite_not_found', 'una sola vez');

-- Si la persona pide el alta con el código después de que la inviten.
select pg_temp.login(2);
insert into link values ('b', invite_member(pg_temp.id(5, 2), 'u6@t.test')), ('b9', invite_member(pg_temp.id(5, 2), 'nueva@t.test'));
select pg_temp.login(6);
select join_gym('box-b');
select is(pg_temp.person(6, 2), 'athlete pending', 'con el código, espera');
select accept_invite(pg_temp.token('b'));
select is(pg_temp.person(6, 2), 'athlete active', 'y con el enlace deja de esperar');
select pg_temp.login(9);
select join_gym('box-b');
select pg_temp.login(2);
select update_member((select id from profiles where gym_id = pg_temp.id(5, 2) and email = 'nueva@t.test'), 'athlete', 'blocked');
select pg_temp.login(9);
select accept_invite(pg_temp.token('b9'));
select is(pg_temp.person(9, 2), 'athlete blocked', 'pero a quien bloquearon después, el enlace no le devuelve el acceso');
select pg_temp.login(2);
select update_member((select id from profiles where gym_id = pg_temp.id(5, 2) and email = 'nueva@t.test'), 'athlete', 'active');
select is_empty('select id from member_invites', 'no queda ninguna pendiente');
select length(invite_member(pg_temp.id(5, 2), 'z@t.test'));
reset role;
insert into auth.users (id, email, email_confirmed_at) values ('10000000-0000-4000-8000-000000000010', 'z@t.test', now());
insert into profiles (user_id, gym_id, email, full_name, role, status)
values ('10000000-0000-4000-8000-000000000010', pg_temp.id(5, 2), 'z@t.test', 'Zeta', 'athlete', 'pending');
update profiles set status = 'active' where email = 'z@t.test';
select is_empty('select id from member_invites where email = ''z@t.test''', 'si la aceptan a mano, la invitación se gasta');
delete from auth.users where email = 'z@t.test';
insert into member_invites (gym_id, email, token_hash) values (pg_temp.id(5, 2), 'z@t.test', private.hash('cerrado'));
update gyms set active = false where id = pg_temp.id(5, 2);
select is_empty($$select * from get_invite('cerrado')$$, 'el enlace de un centro cerrado no sirve');

-- Con tarifa: empieza al entrar, y queda por pagar salvo que sea gratis.
insert into plans (gym_id, id, name, kind, credits, valid_days, price_cents, active) values
  (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Prueba', 'pack', 1, 15, 0, true),
  (pg_temp.id(5, 1), pg_temp.id(4, 2), 'Bono', 'pack', 10, 90, 8000, true),
  (pg_temp.id(5, 1), pg_temp.id(4, 3), 'Retirada', 'pack', 10, 90, 8000, false),
  (pg_temp.id(5, 2), pg_temp.id(4, 4), 'De B', 'pack', 10, 90, 8000, true);
create function pg_temp.bought(p_email text) returns text language sql security definer as $$
  select string_agg(concat_ws(' ', m.plan_name, m.credits, m.starts_on - (now() at time zone 'Europe/Madrid')::date,
    case when m.paid then 'pagada' else 'debe' end), ', ')
  from public.memberships m join public.profiles p on p.id = m.profile_id where p.email = p_email;
$$;
set local role authenticated;
select pg_temp.login(1);
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'p1@t.test', pg_temp.id(4, 3))$$, 'plan_not_found', 'no se invita con una tarifa retirada');
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'p1@t.test', pg_temp.id(4, 4))$$, 'plan_not_found', 'ni con la de otro box');
insert into link select 'p' || n, invite_member(pg_temp.id(5, 1), 'p' || n || '@t.test', pg_temp.id(4, case n when 1 then 1 else 2 end)) from generate_series(1, 5) n;
select is((select count(*)::int from member_invites where plan_id is not null), 5, 'la administración ve con qué tarifa');
reset role;
update plans set active = false where id = pg_temp.id(4, 2);
create function pg_temp.join_by(p_who text) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  values (gen_random_uuid(), p_who || '@t.test', now(), jsonb_build_object('invite', pg_temp.token(p_who)));
$$;
select pg_temp.join_by('p1');
select is(pg_temp.bought('p1@t.test'), 'Prueba 1 0 pagada', 'la gratis queda pagada y empieza hoy');
select pg_temp.join_by('p2');
select is((select status::text from profiles where email = 'p2@t.test') || coalesce(pg_temp.bought('p2@t.test'), ''), 'active', 'si la han retirado, entra sin tarifa');
update plans set active = true where id = pg_temp.id(4, 2);
select pg_temp.join_by('p3');
select is(pg_temp.bought('p3@t.test'), 'Bono 10 0 debe', 'la de pago queda pendiente');
-- Quien se registra con el código y a quien aceptan a mano también la recibe, si la invitación no ha caducado.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select gen_random_uuid(), e, now(), '{"gym_code":"box-a"}' from unnest(array['p4@t.test', 'p5@t.test']) e;
update member_invites set expires_at = now() where email = 'p5@t.test';
set local role authenticated;
select pg_temp.login(1);
select update_member((select id from profiles where email = e), 'athlete', 'active') from unnest(array['p4@t.test', 'p5@t.test']) e;
select is(pg_temp.bought('p4@t.test'), 'Bono 10 0 debe', 'aceptada a mano, recibe la tarifa de su invitación');
select is(pg_temp.bought('p5@t.test'), null, 'pero no la de una caducada');
reset role;
insert into member_invites (gym_id, email, token_hash, plan_id) values (pg_temp.id(5, 1), 'p6@t.test', 'x', pg_temp.id(4, 1));
delete from memberships where plan_id = pg_temp.id(4, 1);
delete from plans where id = pg_temp.id(4, 1);
select is((select count(*)::int from member_invites where email = 'p6@t.test' and plan_id is null), 1, 'borrar la tarifa no borra la invitación');
select is((select count(*)::int from cron.job where jobname = 'clean-member-invites'), 1, 'hay una limpieza programada');

select * from finish();
rollback;
