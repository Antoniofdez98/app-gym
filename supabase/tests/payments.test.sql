-- Quién puede ver y tocar lo que tiene que ver con los cobros. Los recorridos están en `payments.test.ts`.
begin;
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(43);

-- Dos gimnasios, A y B. Administran 1 (A) y 2 (B); 3 y 4 son atletas de A, 5 lo entrena.
truncate public.gyms, public.platform_admins cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select pg_temp.id(1, n), 'u' || n || '@t.test', now(), jsonb_build_object('full_name', 'Persona ' || n)
from generate_series(1, 5) n;
insert into gyms (id, name, code, online_payments) values
  (pg_temp.id(5, 1), 'A', 'box-a', true), (pg_temp.id(5, 2), 'B', 'box-b', true);
insert into profiles (id, user_id, gym_id, email, full_name, role, status)
select pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, case n when 2 then 2 else 1 end), 'u' || n || '@t.test', 'Persona ' || n,
  (case when n <= 2 then 'admin' when n = 5 then 'coach' else 'athlete' end)::member_role, 'active'
from generate_series(1, 5) n;
insert into plans (gym_id, id, name, kind, price_cents, online) values
  (pg_temp.id(5, 1), pg_temp.id(4, 1), 'A en venta', 'monthly', 5000, true),
  (pg_temp.id(5, 1), pg_temp.id(4, 3), 'A en mano', 'monthly', 4000, false),
  (pg_temp.id(5, 2), pg_temp.id(4, 2), 'B en venta', 'monthly', 5000, true);
insert into gym_payment_accounts values (pg_temp.id(5, 1), 'acct_a'), (pg_temp.id(5, 2), 'acct_b');
insert into payment_customers values (pg_temp.id(2, 3), 'cus_3');
insert into subscriptions (id, gym_id, profile_id, plan_id, plan_name, price_cents, status, renews_on, stripe_subscription)
values (pg_temp.id(6, 1), pg_temp.id(5, 1), pg_temp.id(2, 3), pg_temp.id(4, 1), 'A en venta', 5000, 'active', current_date + 20, 'sub_3');
insert into memberships (id, profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on, paid) values
  (pg_temp.id(8, 1), pg_temp.id(2, 4), pg_temp.id(4, 3), 'A en mano', 'monthly', 4000, current_date, current_date + 20, false);
insert into payments (id, gym_id, profile_id, subscription_id, plan_name, amount_cents, status, stripe_intent)
values (pg_temp.id(9, 1), pg_temp.id(5, 1), pg_temp.id(2, 3), pg_temp.id(6, 1), 'A en venta', 5000, 'paid', 'pi_3');

-- Las funciones que llama Stripe solo las usa el servidor ---------------------
select is_empty($$select oid::regprocedure from pg_proc
  where pronamespace = 'public'::regnamespace and starts_with(proname, 'stripe_')
    and (has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute')
      or not has_function_privilege('service_role', oid, 'execute'))$$, 'las stripe_* son solo del servidor');
select is_empty($$select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
  and proname in ('payment_account', 'checkout_info', 'subscription_ref', 'my_live_subscriptions')
  and has_function_privilege('anon', oid, 'execute')$$, 'sin sesión no se pide nada');

set local role authenticated;

-- El socio 3 de A -------------------------------------------------------------
select pg_temp.login(3);
select is((select array_agg(id) from subscriptions), array[pg_temp.id(6, 1)], 've su cuota');
select is((select array_agg(id) from payments), array[pg_temp.id(9, 1)], 've sus pagos');
select is((select array_agg(name) from plans), array['A en venta'], 'de las tarifas, solo las que se venden en la app');
select throws_ok('select stripe_subscription from subscriptions', '42501', null, 'los identificadores de Stripe no se ven');
select throws_ok('select stripe_intent from payments', '42501', null, 'tampoco los de los pagos');
select throws_ok('select * from gym_payment_accounts', '42501', null, 'ni la cuenta del gimnasio');
select throws_ok('select * from payment_customers', '42501', null, 'ni los clientes');
select throws_ok($$insert into payments (gym_id, plan_name, amount_cents, status) values (pg_temp.id(5, 1), 'X', 1, 'paid')$$, '42501', null, 'no apunta pagos');
select throws_ok($$update payments set status = 'paid'$$, '42501', null, 'no los cambia');
select throws_ok($$update subscriptions set ending = true$$, '42501', null, 'no cambia su cuota por su cuenta');
update memberships set paid = true where id = pg_temp.id(8, 1);
select throws_ok($$select payment_account(pg_temp.id(5, 1))$$, 'not_allowed', 'no gestiona la cuenta de cobro');
select throws_ok($$select checkout_info(pg_temp.id(4, 2))$$, 'not_allowed', 'no contrata en otro gimnasio');
select throws_ok($$select checkout_info(pg_temp.id(4, 3))$$, 'plan_not_found', 'ni lo que no está en venta');
select throws_ok($$select checkout_info(pg_temp.id(4, 1))$$, 'already_subscribed', 'ni dos cuotas a la vez');
select throws_ok($$select checkout_info(p_membership => pg_temp.id(8, 1))$$, 'not_allowed', 'no paga la tarifa de otra persona');
select is(subscription_ref(pg_temp.id(6, 1)) ->> 'own', 'true', 'gestiona su cuota');
select is((select count(*)::int from my_live_subscriptions()), 1, 'sabe qué hay que cancelar');
select throws_ok('select delete_my_account()', 'subscription_active', 'no se borra con una cuota en marcha');

-- El socio 4 de A -------------------------------------------------------------
select pg_temp.login(4);
select is((select paid from get_memberships(pg_temp.id(2, 4))), false, 'nadie se la ha dado por pagada');
select is_empty('select id from subscriptions', 'no ve la cuota de otra persona');
select is_empty('select id from payments', 'ni sus pagos');
select throws_ok($$select subscription_ref(pg_temp.id(6, 1))$$, 'subscription_not_found', 'ni la gestiona');
select is(checkout_info(p_membership => pg_temp.id(8, 1)) ->> 'price_cents', '4000', 'paga lo suyo');

-- El entrenador de A ----------------------------------------------------------
select pg_temp.login(5);
select is_empty('select id from payments', 'el entrenador no ve pagos');
select throws_ok($$select payment_account(pg_temp.id(5, 1))$$, 'not_allowed', 'ni la cuenta de cobro');

-- Quien administra B ----------------------------------------------------------
select pg_temp.login(2);
select is_empty('select id from subscriptions', 'no ve cuotas de A');
select is_empty('select id from payments', 'ni pagos de A');
select throws_ok($$select payment_account(pg_temp.id(5, 1))$$, 'not_allowed', 'ni su cuenta de cobro');
select throws_ok($$select subscription_ref(pg_temp.id(6, 1))$$, 'subscription_not_found', 'ni cancela sus cuotas');
select throws_ok($$update gyms set online_payments = true$$, '42501', null, 'no decide si su cuenta puede cobrar');

-- Quien administra A ----------------------------------------------------------
select pg_temp.login(1);
select is((select count(*)::int from payments), 1, 've los pagos de su gimnasio');
select is(subscription_ref(pg_temp.id(6, 1)) ->> 'own', 'false', 'puede cancelar una cuota, no cambiar la tarjeta');

-- El servidor, con la cuenta de B, no toca nada de A --------------------------
reset role;
select stripe_sync_charge('acct_b', 'pi_3', 5000, false);
select stripe_sync_subscription('acct_b', 'sub_3', pg_temp.id(2, 3), pg_temp.id(4, 1), 'canceled', true, 0, 1);
select stripe_sync_payment('acct_b', 'pi_9', pg_temp.id(2, 3), pg_temp.id(4, 1), null, 'paid', 1, 'card');
select is((select p.status || ' ' || s.status || ' ' || (select count(*) from payments)
  from payments p join subscriptions s on s.id = p.subscription_id), 'paid active 1', 'cada cuenta solo afecta a su gimnasio');

-- A desconecta su cuenta con dos domiciliaciones en curso: la de una cuota y la de una tarifa suelta ---------
insert into payments (id, gym_id, profile_id, membership_id, plan_name, amount_cents, status, stripe_intent)
values (pg_temp.id(9, 2), pg_temp.id(5, 1), pg_temp.id(2, 4), pg_temp.id(8, 1), 'A en mano', 4000, 'processing', 'pi_4');
insert into memberships (id, profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on, paid, subscription_id) values
  (pg_temp.id(8, 2), pg_temp.id(2, 3), pg_temp.id(4, 1), 'A en venta', 'monthly', 5000, current_date, current_date + 19, false, pg_temp.id(6, 1));
insert into payments (id, gym_id, profile_id, membership_id, subscription_id, plan_name, amount_cents, status, stripe_intent)
values (pg_temp.id(9, 3), pg_temp.id(5, 1), pg_temp.id(2, 3), pg_temp.id(8, 2), pg_temp.id(6, 1), 'A en venta', 5000, 'processing', 'pi_5');
insert into payments (id, gym_id, profile_id, plan_name, amount_cents, status, stripe_intent)
values (pg_temp.id(9, 4), pg_temp.id(5, 2), pg_temp.id(2, 2), 'B en venta', 5000, 'processing', 'pi_6');
select ok(not private.is_owed(m), 'mientras el pago está en curso, no se reclama') from memberships m where id = pg_temp.id(8, 1);
select stripe_disconnect('acct_a');
select is((select array_agg(status order by id) from payments), array['paid', 'unknown', 'unknown', 'processing'],
  'lo que estaba en curso queda sin confirmar, lo cobrado no cambia, y lo de otro gimnasio tampoco');
select is((select status from subscriptions), 'disconnected', 'la cuota ya no se renueva');
select is((select count(*)::int from memberships where private.is_owed(memberships)), 2, 'las dos tarifas siguen ahí, y están por cobrar');
select is((select ends_on from memberships where id = pg_temp.id(8, 2)), current_date + 19, 'nadie pierde el mes que quizá haya pagado');

set local role authenticated;
select pg_temp.login(1);
select is((select count(*)::int from get_pending_tasks(pg_temp.id(5, 1)) where kind = 'unpaid'), 2, 'el gimnasio las ve por atender');
select is((select online_status from get_memberships(pg_temp.id(2, 3))), 'unknown', 'y sabe que el pago está sin confirmar');
update memberships set paid = true, paid_with = 'transfer' where id = pg_temp.id(8, 2);
select is((select paid from get_memberships(pg_temp.id(2, 3))), true, 'cuando lo comprueba, lo anota');
reset role;

select * from finish();
rollback;
