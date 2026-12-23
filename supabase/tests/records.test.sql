begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(24);

-- Marcas personales y constancia. 1 administra A; 10, 11 y 12 son atletas de A; 13, de B.
truncate public.gyms, public.platform_admins, private.push_devices cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Europe/Madrid')::date; $$;
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'Box A', 'box-a'), (pg_temp.id(5, 2), 'Box B', 'box-b');
create function pg_temp.person(n int, p_role member_role default 'athlete', p_gym int default 1, p_status member_status default 'active')
returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at) values (pg_temp.id(1, n), 'u' || n || '@t.test', now());
  insert into profiles (id, user_id, gym_id, email, full_name, role, status)
  values (pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, p_gym), 'u' || n || '@t.test', 'Socio ' || n, p_role, p_status);
$$;
select pg_temp.person(1, 'admin'), pg_temp.person(10), pg_temp.person(11), pg_temp.person(12), pg_temp.person(13, p_gym => 2);

-- Marcas -----------------------------------------------------------------------
set local role authenticated;
select pg_temp.login(10);
select lives_ok($$insert into personal_records (profile_id, exercise, score_type, score, reps, day)
  values (pg_temp.id(2, 10), 'back-squat', 'weight', 92.5, 3, pg_temp.today())$$, 'apunta un peso');
select lives_ok($$insert into personal_records (profile_id, exercise, score_type, score, extra_reps, rx, day)
  values (pg_temp.id(2, 10), 'cindy', 'rounds_reps', 18, 5, false, pg_temp.today())$$, 'y unas rondas');
select throws_ok($$insert into personal_records (profile_id, exercise, score_type, score, day)
  values (pg_temp.id(2, 10), 'back-squat', 'weight', 90, pg_temp.today())$$, '23514', null, 'un peso lleva sus repeticiones');
select throws_ok($$insert into personal_records (profile_id, exercise, score_type, score, reps, day)
  values (pg_temp.id(2, 10), 'fran', 'time', 200, 1, pg_temp.today())$$, '23514', null, 'y un tiempo no');
select throws_ok($$insert into personal_records (profile_id, exercise, score_type, score, day)
  values (pg_temp.id(2, 10), 'fran', 'time', 0, pg_temp.today())$$, '23514', null, 'nada de tiempos a cero');
select throws_ok($$insert into personal_records (profile_id, exercise, score_type, score, extra_reps, day)
  values (pg_temp.id(2, 10), 'fran', 'time', 200, 3, pg_temp.today())$$, '23514', null, 'ni con repeticiones sueltas');
select throws_ok($$insert into personal_records (profile_id, exercise, score_type, score, day)
  values (pg_temp.id(2, 10), '<b>', 'time', 200, pg_temp.today())$$, '23514', null, 'el ejercicio es un identificador');
select throws_ok($$insert into personal_records (profile_id, exercise, score_type, score, day)
  values (pg_temp.id(2, 11), 'fran', 'time', 200, pg_temp.today())$$, '42501', null, 'no a nombre de otra persona');
select throws_ok($$update personal_records set score = 200$$, '42501', null, 'una marca no se cambia');
select pg_temp.login(11);
select is_empty('select * from personal_records', 'otro socio no las ve');
select pg_temp.login(1);
select is_empty('select * from personal_records', 'ni quien administra');
delete from personal_records;
select pg_temp.login(10);
select is((select count(*)::int from personal_records), 2, 'ni las borra');
delete from personal_records where exercise = 'cindy';
select is((select count(*)::int from personal_records), 1, 'su dueño sí');
insert into personal_records (profile_id, exercise, score_type, score, day)
select pg_temp.id(2, 10), 'fran', 'time', 100 + n, pg_temp.today() from generate_series(1, 999) n;
select throws_ok($$insert into personal_records (profile_id, exercise, score_type, score, day)
  values (pg_temp.id(2, 10), 'fran', 'time', 200, pg_temp.today())$$, 'too_many_records', 'hasta 1.000');

-- Constancia -------------------------------------------------------------------
reset role;
insert into class_types (gym_id, id, name, color) values (pg_temp.id(5, 1), pg_temp.id(3, 1), 'WOD', '#112233');
-- Una clase el martes de cada una de las 30 semanas anteriores, otra ahora mismo (0) y otra mañana (99).
insert into class_sessions (gym_id, id, class_type_id, starts_at, duration_min, capacity)
select pg_temp.id(5, 1), pg_temp.id(6, n), pg_temp.id(3, 1),
  case n when 0 then now() - interval '1 second' when 99 then now() + interval '1 day'
    else (date_trunc('week', pg_temp.today()::timestamp) - n * interval '7 days' + interval '1 day 12 hours') at time zone 'Europe/Madrid' end, 60, 50
from unnest(array(select generate_series(0, 30)) || 99) n;
insert into plans (gym_id, id, name, kind, price_cents) values (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Libre', 'monthly', 5000);
insert into memberships (id, profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on)
select pg_temp.id(8, n), pg_temp.id(2, n), pg_temp.id(4, 1), 'Libre', 'monthly', 5000, pg_temp.today() - 400, pg_temp.today() + 20 from generate_series(10, 12) n;
create function pg_temp.came(n int, weeks int[], p_status booking_status default 'attended') returns void language sql as $$
  insert into bookings (session_id, profile_id, membership_id, status) select pg_temp.id(6, w), pg_temp.id(2, n), pg_temp.id(8, n), p_status from unnest(weeks) w;
$$;
-- 11 vino hace 10 a 5 semanas y las dos últimas. En la 3 y la 4 faltó, pero otro sí vino.
select pg_temp.came(11, array[10, 9, 8, 7, 6, 5, 2, 1]), pg_temp.came(11, array[4], 'no_show'), pg_temp.came(11, array[3], 'late_cancelled'),
  pg_temp.came(11, array[99], 'booked'), pg_temp.came(10, array[4, 3]);
create function pg_temp.me(n int) returns text language sql as $$
  select weeks || ' ' || best_weeks || ' ' || this_week || ' ' || total from get_consistency(pg_temp.id(2, n));
$$;
set local role authenticated;
select pg_temp.login(11);
select is(pg_temp.me(11), '2 6 0 8', 'esta semana aún no rompe la racha, y lo reservado no cuenta');
select is((select this_year from get_consistency(pg_temp.id(2, 11))),
  (select count(*)::int from class_sessions s join bookings b on b.session_id = s.id
    where b.profile_id = pg_temp.id(2, 11) and b.status = 'attended'
      and extract(year from s.starts_at at time zone 'Europe/Madrid') = extract(year from pg_temp.today())), 'las de este año');
select is_empty('select * from get_consistency(pg_temp.id(2, 10))', 'la de otra persona no se ve');
select pg_temp.login(1);
select is_empty('select * from get_consistency(pg_temp.id(2, 11))', 'ni administrando');
select pg_temp.login(12);
select is(pg_temp.me(12), '0 0 0 0', 'quien no ha venido nunca');
reset role;
select pg_temp.came(11, array[0], 'booked');
set local role authenticated;
select pg_temp.login(11);
select is(pg_temp.me(11), '3 6 1 9', 'al venir, suma; sin pasar lista también');
select pg_temp.login(10);
select is(pg_temp.me(10), '0 2 0 2', 'dos semanas sin venir la rompen');
reset role;
-- Las semanas 3 y 4 no viene nadie: el box estaba cerrado.
delete from bookings where profile_id = pg_temp.id(2, 10);
set local role authenticated;
select pg_temp.login(11);
select is(pg_temp.me(11), '9 9 1 9', 'cerrar el box no rompe la racha de nadie');
reset role;
update class_sessions set cancelled_at = now() where id = pg_temp.id(6, 1);
set local role authenticated;
select is(pg_temp.me(11), '8 8 1 8', 'una clase anulada no cuenta');
select pg_temp.login(13);
select is_empty('select * from get_consistency(pg_temp.id(2, 11))', 'nadie de otro gimnasio la ve');

select * from finish();
rollback;
