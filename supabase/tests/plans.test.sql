begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(28);

-- Escenario propio, independiente de los datos de demostración. 1: administra A · 2 y 3: socios de A · 4: administra B
truncate public.bookings, public.memberships, public.class_sessions, public.class_templates,
  public.wods, public.wod_results, public.gyms, public.platform_admins cascade;
delete from auth.users;

create function pg_temp.id(kind int, n int) returns uuid language sql immutable as $$
  select (kind || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;

insert into gyms (id, name, code, booking_open_days, timezone) values
  (pg_temp.id(5, 1), 'A', 'box-a', 60, 'Europe/Madrid'), (pg_temp.id(5, 2), 'B', 'box-b', 60, 'Europe/Madrid');
insert into auth.users (id, email, raw_user_meta_data) select pg_temp.id(1, n), 'u' || n || '@t.test',
  jsonb_build_object('gym_code', case when n = 4 then 'box-b' else 'box-a' end) from generate_series(1, 4) n;
update profiles set id = user_id;
update profiles set status = 'active';
update profiles set role = 'admin' where id in (pg_temp.id(1, 1), pg_temp.id(1, 4));
insert into class_types (gym_id, id, name, color) values
  (pg_temp.id(5, 1), pg_temp.id(3, 1), 'WOD', '#112233'), (pg_temp.id(5, 1), pg_temp.id(3, 2), 'Open Box', '#112233'),
  (pg_temp.id(5, 2), pg_temp.id(3, 3), 'Del B', '#112233');

-- El primer lunes de dentro de una semana, para que las cinco clases caigan en la misma.
create temp table d as select (date_trunc('week', now()) + interval '14 days')::date as monday;
grant select on d to authenticated;
-- 1 a 4: WOD · 5 y 6: open box
insert into class_sessions (gym_id, id, class_type_id, starts_at, duration_min, capacity)
select pg_temp.id(5, 1), pg_temp.id(2, n), pg_temp.id(3, case when n > 4 then 2 else 1 end),
  ((select monday from d) + n / 2 + make_interval(hours => 8 + n)) at time zone 'Europe/Madrid', 60, 10
from generate_series(1, 6) n;

set local role authenticated;
select pg_temp.login(1);

-- Crear tarifas ---------------------------------------------------------------
select lives_ok($$insert into plans (gym_id, name, kind, credits, calendar_month, class_type_ids, price_cents)
  values (pg_temp.id(5, 1), 'Dos al mes', 'monthly', 2, true, array[pg_temp.id(3, 1)], 5000)$$, 'dos clases al mes, sin open box');
select lives_ok($$insert into plans (gym_id, name, kind, class_type_ids, price_cents)
  values (pg_temp.id(5, 1), 'Open box', 'monthly', array[pg_temp.id(3, 2)], 2000)$$, 'solo open box, ilimitada');
select lives_ok($$insert into plans (gym_id, name, kind, weekly_limit, class_type_ids, price_cents)
  values (pg_temp.id(5, 1), 'Dos por semana', 'monthly', 2, array[pg_temp.id(3, 1)], 4000)$$, 'dos por semana, sin open box');
select lives_ok($$insert into plans (gym_id, name, kind, credits, valid_days, price_cents)
  values (pg_temp.id(5, 1), 'Bono', 'pack', 5, 90, 4000)$$, 'y un bono');
reset role;
update plans set id = pg_temp.id(4, array_position(array['Dos al mes', 'Open box', 'Dos por semana', 'Bono'], name));
set local role authenticated;
select throws_ok($$insert into plans (gym_id, name, kind, credits, weekly_limit, price_cents)
  values (pg_temp.id(5, 1), 'X', 'monthly', 12, 3, 1)$$, '23514', null, 'o al mes o por semana, no las dos cosas');
select throws_ok($$insert into plans (gym_id, name, kind, credits, valid_days, calendar_month, price_cents)
  values (pg_temp.id(5, 1), 'X', 'pack', 12, 30, true, 1)$$, '23514', null, 'un bono no va por meses');
select throws_ok($$insert into plans (gym_id, name, kind, class_type_ids, price_cents)
  values (pg_temp.id(5, 1), 'X', 'monthly', '{}', 1)$$, '23514', null, 'sin ninguna actividad no vale');
select throws_ok($$insert into plans (gym_id, name, kind, class_type_ids, price_cents)
  values (pg_temp.id(5, 1), 'X', 'monthly', array[pg_temp.id(3, 3)], 1)$$, 'class_type_not_found', 'ni con actividades de otro gimnasio');
select throws_ok($$update plans set class_type_ids = array[pg_temp.id(3, 3)] where id = pg_temp.id(4, 1)$$,
  'class_type_not_found', 'tampoco al cambiarla');
select throws_ok($$update plans set credits = 99 where id = pg_temp.id(4, 1)$$, '42501', null, 'lo vendido no cambia');

-- Aislamiento -------------------------------------------------------------------
select pg_temp.login(4);
update plans set class_type_ids = null where id = pg_temp.id(4, 1);
select pg_temp.login(1);
select is((select class_type_ids from plans where id = pg_temp.id(4, 1)), array[pg_temp.id(3, 1)], 'otro gimnasio no la toca');
select pg_temp.login(2);
update plans set class_type_ids = null where id = pg_temp.id(4, 1);
select pg_temp.login(1);
select is((select class_type_ids from plans where id = pg_temp.id(4, 1)), array[pg_temp.id(3, 1)], 'ni un socio');

-- El mes ------------------------------------------------------------------------
select assign_membership(pg_temp.id(1, 3), pg_temp.id(4, 1), '2030-12-15', true);
select is((select ends_on from get_memberships(pg_temp.id(1, 3))), '2030-12-31'::date, 'acaba con el mes, aunque empiece a mitad');
select assign_membership(pg_temp.id(1, 3), pg_temp.id(4, 1), '2031-02-01', true);
select is((select ends_on from get_memberships(pg_temp.id(1, 3)) limit 1), '2031-02-28'::date, 'también en febrero');
select assign_membership(pg_temp.id(1, 3), pg_temp.id(4, 2), '2031-03-10', true);
select is((select ends_on from get_memberships(pg_temp.id(1, 3)) limit 1), '2031-04-09'::date, 'las demás, un mes desde que empiezan');

-- Clases del mes y actividades ----------------------------------------------------
-- La fecha se alarga para que no dependa de en qué mes caiga la prueba.
select assign_membership(pg_temp.id(1, 2), pg_temp.id(4, 1), current_date, true);
update memberships set ends_on = (select monday + 30 from d)
where profile_id = pg_temp.id(1, 2);
select is((select class_names from get_memberships(pg_temp.id(1, 2))), array['WOD'], 'se ve qué incluye');
select pg_temp.login(2);
select throws_ok($$select book_class(pg_temp.id(2, 5))$$, 'plan_excludes_class', 'no entra en open box');
select is(book_class(pg_temp.id(2, 1))::text, 'booked', 'gasta la primera');
select is(book_class(pg_temp.id(2, 2))::text, 'booked', 'y la segunda');
select throws_ok($$select book_class(pg_temp.id(2, 3))$$, 'plan_limit_reached', 'no hay una tercera');
select is((select used from get_memberships(pg_temp.id(1, 2))), 2, 'constan dos gastadas');

-- Varias tarifas a la vez -----------------------------------------------------------
select pg_temp.login(1);
select assign_membership(pg_temp.id(1, 2), pg_temp.id(4, 2), (select monday from d), true);
select assign_membership(pg_temp.id(1, 2), pg_temp.id(4, 4), current_date, true);
select pg_temp.login(2);
select is(book_class(pg_temp.id(2, 5))::text, 'booked', 'con la de open box sí entra');
select is((select used from get_memberships(pg_temp.id(1, 2)) where plan_name = 'Bono'), 0, 'sin gastar el bono');
select is(book_class(pg_temp.id(2, 3))::text, 'booked', 'agotado el mes, tira del bono');
select is((select used from get_memberships(pg_temp.id(1, 2)) where plan_name = 'Bono'), 1, 'que gasta una');

-- El límite semanal solo cuenta lo que incluye la tarifa -------------------------------
select pg_temp.login(1);
select assign_membership(pg_temp.id(1, 3), p, (select monday from d), true) from unnest(array[pg_temp.id(4, 2), pg_temp.id(4, 3)]) p;
select pg_temp.login(3);
select book_class(pg_temp.id(2, n)) from unnest(array[5, 6, 1]) n;
select is(book_class(pg_temp.id(2, 2))::text, 'booked', 'el open box no gasta las de la semana');
select throws_ok($$select book_class(pg_temp.id(2, 3))$$, 'plan_limit_reached', 'pero el límite sigue');

-- Las cuotas automáticas copian las clases de la tarifa ---------------------------------
reset role;
insert into memberships (profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on)
values (pg_temp.id(1, 3), pg_temp.id(4, 1), 'Dos al mes', 'monthly', 5000, '2032-01-01', '2032-01-31');
select is((select credits from memberships where starts_on = '2032-01-01'), 2, 'también cada mes que se cobra solo');

select * from finish();
rollback;
