begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(66);

-- Escenario propio, independiente de los datos de demostración.
truncate public.bookings, public.memberships, public.class_sessions, public.class_templates,
  public.wods, public.wod_results, public.gyms, public.platform_admins cascade;
delete from auth.users;
insert into public.gyms (id, name, code, booking_open_days) values
  ('50000000-0000-4000-8000-000000000001', 'Prueba', 'prueba', 21);

insert into auth.users (id, email, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000001', 'ana@t.test', '{"full_name":"Ana Ruiz Gil","role":"admin","gym_code":" PRUEBA "}'),
  ('10000000-0000-4000-8000-000000000002', 'bea@t.test', '{"full_name":"Bea Sol","gym_code":"prueba"}'),
  ('10000000-0000-4000-8000-000000000003', 'cris@t.test', '{"gym_code":"prueba"}'),
  ('10000000-0000-4000-8000-000000000009', 'jefe@t.test', '{"full_name":"Jefe","gym_code":"prueba"}');

create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '10000000-0000-4000-8000-00000000000' || n, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.uid(n int) returns uuid language sql as $$
  select ('10000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.ses(n int) returns uuid language sql as $$
  select ('20000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.gym() returns uuid language sql as $$
  select '50000000-0000-4000-8000-000000000001'::uuid;
$$;
create function pg_temp.st(p_ses int, p_user int) returns text language sql security definer as $$
  select status::text from public.bookings
  where session_id = ('20000000-0000-4000-8000-00000000000' || p_ses)::uuid
    and profile_id = ('10000000-0000-4000-8000-00000000000' || p_user)::uuid;
$$;
create function pg_temp.bid(p_ses int, p_user int) returns uuid language sql security definer as $$
  select id from public.bookings
  where session_id = ('20000000-0000-4000-8000-00000000000' || p_ses)::uuid
    and profile_id = ('10000000-0000-4000-8000-00000000000' || p_user)::uuid;
$$;

-- La ficha usa aquí el mismo id que la cuenta, para simplificar.
update profiles set id = user_id;

select is((select full_name from profiles where id = pg_temp.uid(3)), 'cris', 'sin nombre se usa el correo');
select is((select role::text || status::text from profiles where id = pg_temp.uid(1)), 'athletepending',
  'nadie elige su rol al registrarse');

update profiles set status = 'active' where id <> pg_temp.uid(3);
update profiles set role = 'admin' where id = pg_temp.uid(9);
insert into class_types (gym_id, id, name, color) values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Test', '#112233');
insert into plans (gym_id, id, name, kind, weekly_limit, credits, valid_days, price_cents) values
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Dos', 'monthly', 2, null, null, 5000),
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'Bono 1', 'pack', null, 1, 30, 1000),
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 'Libre', 'monthly', null, null, null, 7000)
;
-- 1: mañana, 1 plaza · 2: dentro de 1 h · 3: ya empezada · 4: dentro de 40 días · 5 y 6: misma semana
insert into class_sessions (gym_id, id, class_type_id, starts_at, duration_min, capacity)
select '50000000-0000-4000-8000-000000000001', pg_temp.ses(n), '30000000-0000-4000-8000-000000000001', at, 60, cap
from (values (1, now() + interval '1 day', 1), (2, now() + interval '1 hour', 1),
  (3, now() - interval '10 min', 5), (4, now() + interval '40 days', 5),
  (5, date_trunc('week', now()) + interval '16 days 10 hours', 5),
  (6, date_trunc('week', now()) + interval '16 days 12 hours', 5),
  (7, date_trunc('week', now()) + interval '16 days 14 hours', 5)) v (n, at, cap);

set local role authenticated;

-- Permisos ------------------------------------------------------------------
select pg_temp.login(3);
select is((select count(*)::int from get_sessions(pg_temp.gym())), 0, 'un socio pendiente no ve las clases');
select throws_ok($$select book_class(pg_temp.ses(1))$$, 'not_allowed', 'un socio pendiente no reserva');
select pg_temp.login(1);
select throws_ok($$update profiles set role = 'admin' where id = pg_temp.uid(1)$$, '42501', null, 'no puede ascenderse');
select throws_ok($$select update_member(pg_temp.uid(1), 'admin', 'active')$$, 'not_allowed', 'ni por la función');
select throws_ok($$insert into bookings (session_id, profile_id, membership_id, status)
  values (pg_temp.ses(1), pg_temp.uid(1), gen_random_uuid(), 'booked')$$, '42501', null, 'no escribe reservas directamente');
select is((select count(*)::int from profiles), 1, 'solo ve su propia ficha');
select throws_ok($$select assign_membership(pg_temp.uid(1), '40000000-0000-4000-8000-000000000003', current_date, true)$$,
  'not_allowed', 'no se asigna tarifas');
select throws_ok($$select cancel_session(pg_temp.ses(1))$$, 'not_allowed', 'no anula clases');
select throws_ok($$select private.promote(pg_temp.ses(1))$$, '42501', null, 'no llega a las funciones internas');
select is_empty($$select * from get_memberships(pg_temp.uid(2))$$, 'no ve tarifas de otros');

-- Tarifas -------------------------------------------------------------------
select throws_ok($$select book_class(pg_temp.ses(1))$$, 'no_membership', 'sin tarifa no reserva');
select pg_temp.login(9);
select lives_ok($$select assign_membership(pg_temp.uid(1), '40000000-0000-4000-8000-000000000003', current_date - 1, true)$$, 'asigna mensual');
select lives_ok($$select assign_membership(pg_temp.uid(2), '40000000-0000-4000-8000-000000000001', current_date - 1, false)$$, 'asigna limitada');
select is((select ends_on from get_memberships(pg_temp.uid(1))), ((current_date - 1) + interval '1 month')::date - 1, 'caduca al mes');

-- Reservas y lista de espera -----------------------------------------------
select pg_temp.login(1);
select is(book_class(pg_temp.ses(1))::text, 'booked', 'reserva la única plaza');
select throws_ok($$select book_class(pg_temp.ses(1))$$, 'already_booked', 'no reserva dos veces');
select throws_ok($$select book_class(pg_temp.ses(3))$$, 'class_started', 'no reserva una clase empezada');
select throws_ok($$select book_class(pg_temp.ses(4))$$, 'not_open_yet', 'no reserva antes de tiempo');
select throws_ok($$select book_class(pg_temp.ses(2), pg_temp.uid(2))$$, 'not_allowed', 'no apunta a otros');
select pg_temp.login(2);
select is(book_class(pg_temp.ses(1))::text, 'waitlisted', 'con la clase llena entra en lista de espera');
select is((select my_position from get_sessions(pg_temp.gym(), p_id => pg_temp.ses(1))), 1, 'ocupa el puesto 1');
select throws_ok($$select cancel_booking(pg_temp.bid(1, 1))$$, 'not_allowed', 'no cancela reservas ajenas');
select results_eq($$select name from get_attendees(pg_temp.ses(1))$$, array['Ana R.'], 've solo nombre e inicial');
select pg_temp.login(1);
select is(cancel_booking(pg_temp.bid(1, 1))::text, 'cancelled', 'cancela a tiempo');
select is(pg_temp.st(1, 2), 'booked', 'la primera de la lista ocupa la plaza');

-- Cancelación tardía --------------------------------------------------------
select is(book_class(pg_temp.ses(2))::text, 'booked', 'reserva una clase inminente');
select pg_temp.login(2);
select is(book_class(pg_temp.ses(2))::text, 'waitlisted', 'otra persona espera');
select pg_temp.login(1);
select is(cancel_booking(pg_temp.bid(2, 1))::text, 'late_cancelled', 'fuera de plazo cuenta como tardía');
select is(book_class(pg_temp.ses(2))::text, 'waitlisted', 'vuelve a la lista de espera');
select is(cancel_booking(pg_temp.bid(2, 1))::text, 'late_cancelled', 'salir de la lista no borra la tardía');
select pg_temp.login(2);
select is(cancel_booking(pg_temp.bid(2, 2))::text, 'cancelled', 'quien entró fuera de plazo sale sin penalización');

-- Límite semanal ------------------------------------------------------------
select lives_ok($$select book_class(pg_temp.ses(5)), book_class(pg_temp.ses(6))$$, 'dos clases en la semana');
select throws_ok($$select book_class(pg_temp.ses(7))$$, 'plan_limit_reached', 'la tercera supera el límite');
select pg_temp.login(9);
select lives_ok($$select assign_membership(pg_temp.uid(2), '40000000-0000-4000-8000-000000000002', current_date, true)$$, 'compra un bono');
select pg_temp.login(2);
select is(book_class(pg_temp.ses(7))::text, 'booked', 'la tercera sale del bono');

-- Gestión -------------------------------------------------------------------
select pg_temp.login(9);
select lives_ok($$select cancel_session(pg_temp.ses(7))$$, 'anula una clase');
select is((select used from get_memberships(pg_temp.uid(2)) where kind = 'pack'), 0, 'anular devuelve el bono');
select book_class(pg_temp.ses(1), pg_temp.uid(1));
select is(pg_temp.st(1, 1), 'waitlisted', 'el personal apunta y respeta el aforo');
update class_sessions set capacity = 2 where id = pg_temp.ses(1);
select is(pg_temp.st(1, 1), 'booked', 'ampliar aforo hace entrar a la lista de espera');
select lives_ok($$select update_member(pg_temp.uid(2), 'athlete', 'blocked')$$, 'bloquea a un socio');
select is(pg_temp.st(5, 2), 'cancelled', 'bloquear libera sus reservas');
select throws_ok($$select delete_my_account()$$, 'last_admin', 'el último administrador no puede borrarse');

-- Pasar lista y puntuar -------------------------------------------------------
select throws_ok($$select set_attendance(pg_temp.bid(1, 1), 'no_show')$$, 'class_not_started', 'no se pasa lista el día antes');
reset role;
insert into wods (gym_id, id, day, title, description, score_type, published)
values (pg_temp.gym(), pg_temp.ses(9), current_date, 'Fran', '', 'time', true);
set local role authenticated;
select pg_temp.login(1);
select throws_ok($$insert into wod_results (wod_id, profile_id, score) values (pg_temp.ses(9), pg_temp.uid(1), 0)$$, 'invalid_score', 'nadie acaba en 0:00');
select throws_ok($$update profiles set full_name = '  ' where id = pg_temp.uid(1)$$, '23514', null, 'el nombre no puede quedar en blanco');

-- Lista de espera sin llegar a entrar ----------------------------------------
reset role;
insert into memberships (id, profile_id, plan_id, plan_name, kind, credits, price_cents, starts_on, ends_on)
values (pg_temp.ses(8), pg_temp.uid(3), '40000000-0000-4000-8000-000000000002', 'Bono 1', 'pack', 1, 1000, current_date - 9, current_date + 60);
update profiles set status = 'active' where id = pg_temp.uid(3);
insert into bookings (session_id, profile_id, membership_id, status) values (pg_temp.ses(3), pg_temp.uid(3), pg_temp.ses(8), 'waitlisted');
set local role authenticated;
select pg_temp.login(3);
select is((select used from get_memberships(pg_temp.uid(3))), 0, 'esperar sin entrar no gasta el bono');
select is(book_class(pg_temp.ses(5))::text, 'booked', 'y puede usarlo en otra clase');
select is((select used from get_memberships(pg_temp.uid(3))), 1, 'que sí lo gasta');
select pg_temp.login(9);

-- Horario: hora local constante aunque cambie el horario de verano ------------
insert into class_templates (gym_id, class_type_id, weekday, start_time, duration_min, capacity)
select pg_temp.gym(), '30000000-0000-4000-8000-000000000001', d, '18:00', 60, 10 from generate_series(1, 7) d;
select is((select array_agg(distinct start_time) from get_sessions(pg_temp.gym()) s
  join class_sessions c on c.id = s.id where c.template_id is not null), array['18:00'], 'genera clases a la hora local');
create temp table before as select count(*) n from class_sessions where template_id is not null;
update gyms set timezone = 'Atlantic/Canary', booking_open_days = 21 where id = pg_temp.gym();
select is((select array_agg(distinct start_time) from get_sessions(pg_temp.gym()) s
  join class_sessions c on c.id = s.id where c.template_id is not null), array['18:00'], 'al cambiar de zona se mantiene la hora local');
select ok((select count(*) from class_sessions where template_id is not null) - (select n from before) in (0, 1),
  'y las clases no se duplican');
select remove_template(id) from class_templates;
select is((select count(*)::int from class_sessions where template_id is not null), 0, 'quitar el hueco borra las vacías');

-- Reservas que se abren por semanas -----------------------------------------
reset role;
create function pg_temp.opens(p_weekday int, p_time time, p_day date) returns text language sql as $$
  select to_char(private.opens_at(jsonb_populate_record(g, jsonb_build_object('timezone', 'Europe/Madrid', 'booking_open_days', 7,
    'booking_open_weekday', p_weekday, 'booking_open_time', p_time)), p_day) at time zone 'Europe/Madrid', 'YYYY-MM-DD HH24:MI')
  from gyms g where id = pg_temp.gym();
$$;
create function pg_temp.week(n int) returns table (id uuid, bookable boolean, opens_day date, opens_time text) language sql as $$
  select s.id, s.bookable, s.opens_day, s.opens_time from get_sessions(pg_temp.gym()) s
  join class_sessions c on c.id = s.id and c.template_id is not null, gyms g
  where g.id = pg_temp.gym() and date_trunc('week', s.day::timestamp) = date_trunc('week', now() at time zone g.timezone) + n * interval '7 days';
$$;
select is(pg_temp.opens(null, '20:00', '2027-01-06'), '2026-12-30 00:00', 'sin día elegido, cada clase unos días antes');
select is(pg_temp.opens(7, '20:00', '2027-01-04'), '2027-01-03 20:00', 'el domingo se abre el lunes siguiente');
select is(pg_temp.opens(7, '20:00', '2027-01-10'), '2027-01-03 20:00', 'y toda su semana, hasta el domingo');
select is(pg_temp.opens(1, '08:00', '2027-01-10'), '2026-12-28 08:00', 'abrir en lunes es para la semana siguiente');
select is(pg_temp.opens(7, '20:00', '2027-03-31'), '2027-03-28 20:00', 'la hora es la local aunque cambie ese día');
set local role authenticated;
select pg_temp.login(9);
insert into class_templates (gym_id, class_type_id, weekday, start_time, duration_min, capacity)
select pg_temp.gym(), '30000000-0000-4000-8000-000000000001', d, '18:00', 60, 10 from generate_series(1, 7) d;
update gyms set booking_open_weekday = 1, booking_open_time = '00:00' where id = pg_temp.gym();
select results_eq('select count(*)::int, bool_and(bookable), count(opens_day)::int from pg_temp.week(1)', $$values (7, true, 0)$$,
  'abierta la semana siguiente, se puede reservar entera');
select results_eq('select count(*)::int, bool_or(bookable), count(distinct opens_day)::int from pg_temp.week(2)', $$values (7, false, 1)$$,
  'la de después está entera en el calendario, pero cerrada');
update gyms set booking_open_weekday = 7, booking_open_time = '23:59:59' where id = pg_temp.gym();
select results_eq('select bool_or(bookable), min(opens_time) from pg_temp.week(1)', $$values (false, '23:59')$$,
  'antes de la hora no se abre, y se sabe cuándo');
select throws_ok(format('select book_class(%L)', (select id from pg_temp.week(1) limit 1)), 'not_open_yet',
  'ni se puede reservar llamando a la función');
select throws_ok('update gyms set booking_open_weekday = 8', '23514', null, 'el día es de lunes a domingo');
select pg_temp.login(2);
update gyms set booking_open_weekday = null where id = pg_temp.gym();
select is((select booking_open_weekday from gyms where id = pg_temp.gym()), 7, 'solo lo cambia la administración');

select pg_temp.login(1);
select delete_my_account();
reset role;
select is((select count(*)::int from auth.users where id = pg_temp.uid(1)), 0, 'borra la cuenta');

select * from finish();
rollback;
