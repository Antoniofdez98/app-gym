begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(16);

-- 1 administra A, 2 es su entrenador, 3 administra B y del 10 en adelante son atletas de A.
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
insert into plans (gym_id, id, name, kind, credits, calendar_month, price_cents) values
  (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Libre', 'monthly', null, false, 5000),
  (pg_temp.id(5, 1), pg_temp.id(4, 2), '12 al mes', 'monthly', 12, true, 6000),
  (pg_temp.id(5, 1), pg_temp.id(4, 3), 'Retirada', 'monthly', null, false, 1000);
insert into plans (gym_id, id, name, kind, credits, valid_days, price_cents)
values (pg_temp.id(5, 1), pg_temp.id(4, 4), 'Bono', 'pack', 10, 90, 7000);
update plans set active = false where id = pg_temp.id(4, 3);
-- Acaba a los `p_ends` días de hoy.
create function pg_temp.covered(n int, p_plan int, p_ends int, p_paid boolean default true) returns void language sql as $$
  insert into memberships (profile_id, plan_id, plan_name, kind, credits, price_cents, starts_on, ends_on, paid)
  select pg_temp.id(2, n), id, 'Como se llamaba', kind, credits, 100, pg_temp.today() + p_ends - 29, pg_temp.today() + p_ends, p_paid
  from plans where id = pg_temp.id(4, p_plan);
$$;
select pg_temp.person(1, 'admin'), pg_temp.person(2, 'coach'), pg_temp.person(3, 'admin', 2);
select pg_temp.person(n) from generate_series(10, 20) n;
select pg_temp.covered(10, 1, 5);
select pg_temp.covered(11, 2, 0, false);                             -- acaba hoy y está sin pagar
select pg_temp.covered(12, 1, -20);                                  -- acabó hace 20 días
select pg_temp.covered(13, 1, -32);                                  -- hace demasiado
select pg_temp.covered(14, 1, 11);                                   -- falta demasiado
select pg_temp.covered(15, 1, 3), pg_temp.covered(15, 1, 33);        -- ya tiene la siguiente
select pg_temp.covered(16, 3, 3);                                    -- esa tarifa ya no se vende
select pg_temp.covered(17, 4, 3);                                    -- un bono no se renueva
select pg_temp.covered(18, 1, 3);                                    -- bloqueado
update profiles set status = 'blocked' where id = pg_temp.id(2, 18);
select pg_temp.covered(19, 1, 3), pg_temp.covered(20, 1, 3);         -- 19 paga sola; 20 la canceló
insert into subscriptions (gym_id, profile_id, plan_id, plan_name, price_cents, status, renews_on, stripe_subscription)
select pg_temp.id(5, 1), pg_temp.id(2, n), pg_temp.id(4, 1), 'Libre', 5000, s, pg_temp.today() + 4, 'sub_' || n
from (values (19, 'active'), (20, 'canceled')) v (n, s);

set local role authenticated;
select pg_temp.login(1);
select results_eq($$select full_name, ended_on - pg_temp.today(), starts_on - pg_temp.today(), unpaid from get_renewals(pg_temp.id(5, 1))$$,
  $$values ('Socio 10', 5, 6, false), ('Socio 11', 0, 1, true), ('Socio 12', -20, 0, false), ('Socio 20', 3, 4, false)$$,
  'sale quien acaba pronto o hace poco y no tiene nada después');
select results_eq($$select distinct plan_name, price_cents from get_renewals(pg_temp.id(5, 1)) order by 2$$,
  $$values ('Libre', 5000), ('12 al mes', 6000)$$, 'con el nombre y el precio de hoy');

select pg_temp.login(2);
select is_empty('select * from get_renewals(pg_temp.id(5, 1))', 'un entrenador no ve la lista');
select throws_ok($$select renew_memberships(pg_temp.id(5, 1), array[pg_temp.id(2, 10)])$$, 'not_allowed', 'ni renueva');
select pg_temp.login(10);
select throws_ok($$select renew_memberships(pg_temp.id(5, 1), array[pg_temp.id(2, 10)])$$, 'not_allowed', 'ni un socio a sí mismo');
select pg_temp.login(3);
select is_empty('select * from get_renewals(pg_temp.id(5, 1))', 'quien administra B no ve a los de A');
select throws_ok($$select renew_memberships(pg_temp.id(5, 1), array[pg_temp.id(2, 10)])$$, 'not_allowed', 'ni los renueva');
select is(renew_memberships(pg_temp.id(5, 2), array[pg_temp.id(2, 10)]), 0, 'tampoco pasándolos por su gimnasio');

select pg_temp.login(1);
select is(renew_memberships(pg_temp.id(5, 1), array[pg_temp.id(2, 10), pg_temp.id(2, 11), pg_temp.id(2, 12), pg_temp.id(2, 15), pg_temp.id(2, 19)]), 3,
  'renueva a los elegidos que están en la lista');
select is(renew_memberships(pg_temp.id(5, 1), array[pg_temp.id(2, 10), pg_temp.id(2, 11), pg_temp.id(2, 12)]), 0, 'repetirlo no duplica nada');
select results_eq($$select full_name from get_renewals(pg_temp.id(5, 1))$$, array['Socio 20'], 'y salen de la lista');
create temp view renewed as select m.* from memberships m where m.plan_name <> 'Como se llamaba';
select is((select row(starts_on, ends_on, plan_name, price_cents, paid)::text from renewed where profile_id = pg_temp.id(2, 10)),
  row(pg_temp.today() + 6, (pg_temp.today() + 6 + interval '1 month')::date - 1, 'Libre', 5000, false)::text, 'un mes más, pendiente de pago');
select is((select ends_on from renewed where profile_id = pg_temp.id(2, 11)),
  (date_trunc('month', (pg_temp.today() + 1)::timestamp) + interval '1 month')::date - 1, 'la de mes natural llega a fin de mes');
select is((select credits from renewed where profile_id = pg_temp.id(2, 11)), 12, 'con sus clases');
select is((select starts_on from renewed where profile_id = pg_temp.id(2, 12)), pg_temp.today(), 'la que ya había acabado empieza hoy');
select is(renew_memberships(pg_temp.id(5, 1), null), 0, 'sin elegir a nadie no hace nada');

select * from finish();
rollback;
