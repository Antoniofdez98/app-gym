begin;
select plan(21);

delete from private.monitor;
delete from private.web_checks;
delete from private.backups;
delete from cron.job_run_details;
truncate public.gyms cascade;
delete from auth.users;

set local role anon;
select ok(public.platform_ok(), 'sin nada que vigilar, todo va bien, y se puede preguntar sin cuenta');
reset role;

insert into private.monitor (web_url) values ('https://demo.test');
select ok(not public.platform_ok(), 'si nadie comprueba la web, avisa');
insert into private.web_checks (at, ok) values (now() - interval '20 minutes', true), (now() - interval '10 minutes', false);
select ok(public.platform_ok(), 'un fallo suelto de la web no es para avisar');
insert into private.web_checks (at, ok) values (now(), false);
select ok(not public.platform_ok(), 'dos seguidos, sí');
update private.web_checks set ok = true;

insert into private.backups (at, bytes) values (now() - interval '60 hours', 1), (now() - interval '20 hours', 1);
select ok(public.platform_ok(), 'la última copia es reciente');
delete from private.backups where at > now() - interval '30 hours';
select ok(not public.platform_ok(), 'hace demasiado de la última copia');
delete from private.backups;

insert into cron.job_run_details (jobid, runid, status, start_time)
select jobid, 1000001, 'failed', now() - interval '2 minutes' from cron.job where jobname = 'push';
select ok(not public.platform_ok(), 'una tarea ha fallado');
insert into cron.job_run_details (jobid, runid, status, start_time)
select jobid, 1000002, 'succeeded', now() from cron.job where jobname = 'push';
select ok(public.platform_ok(), 'la tarea ya funciona');

-- Los cobros que se quedan a medias ----------------------------------------------
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
-- Los días son los del gimnasio, no los del servidor.
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'Europe/Madrid')::date;
$$;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values (pg_temp.id(1, 1), 'u1@t.test', now(), jsonb_build_object('full_name', 'Persona 1'));
insert into public.gyms (id, name, code, timezone) values (pg_temp.id(5, 1), 'A', 'box-a', 'Europe/Madrid');
insert into public.profiles (id, user_id, gym_id, email, full_name, role, status)
values (pg_temp.id(2, 1), pg_temp.id(1, 1), pg_temp.id(5, 1), 'u1@t.test', 'Persona 1', 'athlete', 'active');
insert into public.plans (gym_id, id, name, kind, price_cents) values (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Libre', 'monthly', 5000);
insert into public.gym_payment_accounts (gym_id, stripe_account, connected_at) values (pg_temp.id(5, 1), 'acct_a', now() - interval '60 days');

insert into public.subscriptions (id, gym_id, profile_id, plan_id, plan_name, price_cents, status, renews_on, stripe_subscription)
values (pg_temp.id(6, 1), pg_temp.id(5, 1), pg_temp.id(2, 1), pg_temp.id(4, 1), 'Libre', 5000, 'active', pg_temp.today() - 1, 'sub_1');
select ok(public.platform_ok(), 'una cuota que se renovaba ayer tiene un día de margen');
update public.subscriptions set renews_on = pg_temp.today() - 2;
select ok(not public.platform_ok(), 'con más retraso, el aviso de Stripe no ha llegado');
update public.subscriptions set status = 'canceled';
select ok(public.platform_ok(), 'una cuota cancelada ya no se renueva');

insert into public.payments (gym_id, profile_id, plan_name, amount_cents, status, method, stripe_intent, created_at, status_at)
values (pg_temp.id(5, 1), pg_temp.id(2, 1), 'Libre', 5000, 'processing', 'sepa_debit', 'pi_1', now() - interval '14 days', now() - interval '14 days');
select ok(public.platform_ok(), 'una domiciliación tarda hasta dos semanas en confirmarse');
update public.payments set status_at = now() - interval '16 days';
select ok(not public.platform_ok(), 'más tiempo sin confirmar es un aviso perdido');
update public.payments set status = 'processing';
select ok(not public.platform_ok(), 'que Stripe repita el mismo estado no empieza el plazo de nuevo');
update public.payments set status = 'failed';
select ok(public.platform_ok(), 'un pago fallido no está a medias');
-- Stripe reintenta más tarde un cobro fallido.
update public.payments set status_at = now() - interval '20 days';
update public.payments set status = 'processing';
select is((select status_at from public.payments), now(), 'al reintentarlo vuelve a estar en curso desde ese momento');

-- El gimnasio desconecta su cuenta con ese pago en curso: ya no llegarán más avisos de él.
update public.payments set status_at = now() - interval '16 days';
select ok(not public.platform_ok(), 'el pago vuelve a llevar demasiado sin confirmar');
select public.stripe_disconnect('acct_a');
select ok(public.platform_ok(), 'lo que se cobraba con una cuenta desconectada no es un aviso perdido');
select public.stripe_save_account(pg_temp.id(5, 1), 'acct_b');
select ok(public.platform_ok(), 'tampoco al conectar otra cuenta');
insert into public.payments (gym_id, profile_id, plan_name, amount_cents, status, method, stripe_intent, status_at)
values (pg_temp.id(5, 1), pg_temp.id(2, 1), 'Libre', 5000, 'processing', 'sepa_debit', 'pi_2', now() - interval '16 days');
select ok(not public.platform_ok(), 'los pagos de la cuenta nueva sí se vigilan');

select hasnt_function('public', 'backup_dump', 'nadie prepara la copia entera en memoria');

select * from finish();
rollback;
