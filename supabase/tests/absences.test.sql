begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(37);

-- Gimnasio A: administradora (1), entrenador (2) y atletas (10 en adelante). B: su administradora (3).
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
create function pg_temp.person(n int, p_name text, p_role member_role default 'athlete', p_gym int default 1) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at) values (pg_temp.id(1, n), 'u' || n || '@t.test', now());
  insert into profiles (id, user_id, gym_id, email, full_name, phone, role, status, created_at)
  values (pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, p_gym), 'u' || n || '@t.test', p_name, '600000000', p_role, 'active', now() - interval '200 days');
$$;
insert into plans (gym_id, id, name, kind, price_cents) values (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Libre', 'monthly', 5000);
insert into class_types (gym_id, id, name, color) values (pg_temp.id(5, 1), pg_temp.id(3, 1), 'WOD', '#112233');
-- Una clase al día, de hace 120 días a dentro de 5; la de hoy ya ha pasado.
insert into class_sessions (gym_id, id, class_type_id, starts_at, duration_min, capacity)
select pg_temp.id(5, 1), pg_temp.id(6, 500 + n), pg_temp.id(3, 1),
  case n when 0 then now() - interval '1 second' else (pg_temp.today() + n + time '12:00') at time zone 'Europe/Madrid' end, 60, 50
from generate_series(-120, 5) n;
-- Tarifa del día `p_from` al `p_to`, contados desde hoy.
create function pg_temp.covered(n int, p_from int, p_to int) returns void language sql as $$
  insert into memberships (profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on)
  values (pg_temp.id(2, n), pg_temp.id(4, 1), 'Libre', 'monthly', 5000, pg_temp.today() + p_from, pg_temp.today() + p_to);
$$;
create function pg_temp.came(n int, days int[], p_status booking_status default 'attended') returns void language sql as $$
  insert into bookings (session_id, profile_id, membership_id, status)
  select pg_temp.id(6, 500 + d), pg_temp.id(2, n), (select id from memberships where profile_id = pg_temp.id(2, n) limit 1), p_status
  from unnest(days) d;
$$;
create function pg_temp.every(p_from int, p_to int, p_step int) returns int[] language sql as $$
  select array_agg(d) from generate_series(p_from, p_to, p_step) d;
$$;
create function pg_temp.kind(n int) returns text language sql as $$
  select coalesce((select kind from get_absences(pg_temp.id(5, 1)) where profile_id = pg_temp.id(2, n)), 'nada');
$$;

select pg_temp.person(1, 'Administradora', 'admin'), pg_temp.person(2, 'Entrenador', 'coach'), pg_temp.person(3, 'De B', 'admin', 2);
select pg_temp.person(n, 'Socio ' || n), pg_temp.covered(n, -120, 20) from generate_series(10, 23) n;
-- 10 viene cada dos días: además, hace que el gimnasio no parezca parado.
select pg_temp.came(10, pg_temp.every(-120, 0, 2));
select pg_temp.came(11, pg_temp.every(-90, -14, 2));                       -- dejó de venir hace 14 días
select pg_temp.came(12, pg_temp.every(-90, -13, 7));                -- hace 13: todavía no
select pg_temp.came(13, pg_temp.every(-90, -22, 2) || array[-10, -1]);     -- venía 3 o 4 días por semana
select pg_temp.came(14, pg_temp.every(-90, 0, 14) || -5);                  -- siempre ha venido poco
select pg_temp.came(16, pg_temp.every(-90, -20, 2)), pg_temp.came(16, array[3], 'booked');       -- tiene plaza
select pg_temp.came(17, pg_temp.every(-90, -20, 2)), pg_temp.came(17, array[-9, -4], 'no_show'), pg_temp.came(17, array[3], 'booked'); -- reserva y falta
select pg_temp.came(18, pg_temp.every(-90, 0, 3), 'booked');               -- nadie le pasa lista
select pg_temp.came(19, pg_temp.every(-90, -20, 2)), pg_temp.came(19, array[-2], 'late_cancelled'), pg_temp.came(19, array[-3], 'waitlisted');
select pg_temp.came(20, pg_temp.every(-90, -30, 2)), pg_temp.came(21, pg_temp.every(-110, -80, 2)), pg_temp.came(22, pg_temp.every(-110, -80, 2));
delete from memberships m where profile_id in (pg_temp.id(2, 15)) ;
select pg_temp.covered(15, -40, -11), pg_temp.covered(15, -10, 20);        -- renovó sin haber venido nunca
update memberships set ends_on = pg_temp.today() - 25 where profile_id = pg_temp.id(2, 20);  -- no renovó
update memberships set ends_on = pg_temp.today() - 70 where profile_id in (pg_temp.id(2, 21), pg_temp.id(2, 22));
select pg_temp.covered(22, -3, 27);                                        -- se fue y acaba de volver a pagar
delete from memberships where profile_id = pg_temp.id(2, 23);
select pg_temp.covered(23, -5, 25);                                        -- nuevo, aún no ha venido

set local role authenticated;
select pg_temp.login(1);

-- Quién sale y por qué -----------------------------------------------------------
select is(pg_temp.kind(10), 'nada', 'quien viene no sale');
select is(pg_temp.kind(11), 'stopped', 'a los 14 días sin venir, sale');
select is(pg_temp.kind(12), 'nada', 'a los 13, no');
select is(pg_temp.kind(13), 'less', 'quien viene mucho menos que antes, también');
select results_eq($$select usual_per_week, recent_per_week from get_absences(pg_temp.id(5, 1)) where profile_id = pg_temp.id(2, 13)$$,
  $$values (3.5, 0.7)$$, 'con lo que venía y lo que viene');
select is(pg_temp.kind(14), 'nada', 'quien siempre ha venido poco, no');
select is(pg_temp.kind(15), 'never', 'quien paga y no ha venido nunca sale, aunque haya renovado hace poco');
select is(pg_temp.kind(16), 'nada', 'con plaza en otra clase, no hace falta');
select is(pg_temp.kind(17), 'stopped', 'salvo que reserve y falte');
select is(pg_temp.kind(18), 'nada', 'si no se pasa lista, la reserva cuenta como visita');
select is(pg_temp.kind(19), 'stopped', 'cancelar tarde o quedarse en espera no es venir');
select is(pg_temp.kind(20), 'stopped', 'quien no renovó hace poco sigue saliendo');
select is(pg_temp.kind(21), 'nada', 'a los dos meses sin tarifa ya no');
select is(pg_temp.kind(22), 'nada', 'a quien vuelve a pagar se le da tiempo');
select is(pg_temp.kind(23), 'nada', 'y a quien empieza');
select results_eq($$select last_visit, days_away, phone from get_absences(pg_temp.id(5, 1)) where profile_id = pg_temp.id(2, 11)$$,
  $$values (pg_temp.today() - 14, 14, '600000000')$$, 'con su última visita y cómo contactarle');
select results_eq($$select last_visit, last_30_days from get_attendance(pg_temp.id(2, 13))$$,
  $$values (pg_temp.today() - 1, 6)$$, 'la ficha dice cuándo vino y cuánto');

-- El gimnasio elige el plazo -------------------------------------------------------
update gyms set absence_days = 13 where id = pg_temp.id(5, 1);
select is(pg_temp.kind(12), 'stopped', 'con un plazo de 13 días, sale antes');
select throws_ok($$update gyms set absence_days = 1 where id = pg_temp.id(5, 1)$$, '23514', null, 'pero no de un día');
update gyms set absence_days = 14 where id = pg_temp.id(5, 1);

-- Apuntar que se ha contactado -------------------------------------------------------
select lives_ok($$select set_followup(pg_temp.id(2, 11), 14)$$, 'se apunta que ya se le ha escrito');
select results_eq($$select contacted_on, snoozed_until from get_absences(pg_temp.id(5, 1)) where profile_id = pg_temp.id(2, 11)$$,
  $$values (pg_temp.today(), pg_temp.today() + 14)$$, 'y queda apartado');
select throws_ok($$select set_followup(pg_temp.id(2, 11), 1000)$$, '23514', null, 'no para siempre');
select set_followup(pg_temp.id(2, 10), 14);
select is((select kind from get_absences(pg_temp.id(5, 1)) where profile_id = pg_temp.id(2, 10)), null, 'de quien se contactó se ve si ha vuelto');
select set_followup(pg_temp.id(2, 10));
select is((select count(*)::int from get_absences(pg_temp.id(5, 1)) where profile_id = pg_temp.id(2, 10)), 0, 'y se puede deshacer');
select throws_ok('select * from member_followups', '42501', null, 'la tabla no se lee directamente');

-- Permisos ----------------------------------------------------------------------------
select pg_temp.login(2);
select is_empty($$select * from get_absences(pg_temp.id(5, 1))$$, 'un entrenador no ve la lista');
select throws_ok($$select set_followup(pg_temp.id(2, 11), 14)$$, 'not_allowed', 'ni apunta nada');
select pg_temp.login(11);
select is_empty($$select * from get_absences(pg_temp.id(5, 1))$$, 'un atleta, tampoco');
select is((select last_visit from get_attendance(pg_temp.id(2, 13))), null, 'ni cuándo viene otra persona');
select throws_ok($$select private.absences(pg_temp.id(5, 1))$$, '42501', null, 'ni saltándose la comprobación');

-- Aviso de los lunes ----------------------------------------------------------------------
reset role;
insert into private.push_devices (token, user_id) values ('ExponentPushToken[a]', pg_temp.id(1, 1)), ('ExponentPushToken[b]', pg_temp.id(1, 3));
select private.notify_absences('2026-12-21 09:30+00'); -- en Madrid, lunes a las 10:30
select is((select string_agg(title, '|') from private.push_queue), '5 socios están dejando de venir',
  'los lunes a las 10 se avisa a la administración, sin contar a quien ya se contactó, y solo a la de ese gimnasio');
select private.notify_absences('2026-12-21 10:30+00');
select private.notify_absences('2026-12-22 09:30+00');
select is((select count(*)::int from private.push_queue), 1, 'a otra hora u otro día, no');
update profiles set notifications_off = '{absences}' where id = pg_temp.id(2, 1);
select private.notify_absences('2026-12-21 09:30+00');
select is((select count(*)::int from private.push_queue), 1, 'y se puede apagar');

-- Vacaciones: tres semanas sin que venga nadie -------------------------------------------------
update class_sessions set cancelled_at = now() where starts_at < now() and starts_at > now() - interval '21 days 12 hours';
delete from member_followups;
set local role authenticated;
select pg_temp.login(1);
select is(pg_temp.kind(10), 'nada', 'si el gimnasio cierra, nadie ha dejado de venir');
select is(pg_temp.kind(12), 'nada', 'aunque no viniera justo antes');
select is(pg_temp.kind(20), 'nada', 'los días cerrados no suman');
select is((select days_away from get_absences(pg_temp.id(5, 1)) where profile_id = pg_temp.id(2, 21)), null, 'y quien se fue sigue fuera');

select * from finish();
rollback;
