begin;
select plan(58);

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
select ok(not public.platform_ok(), 'más tiempo en curso es un aviso perdido');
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
select ok(not public.platform_ok(), 'el pago vuelve a llevar demasiado en curso');
select public.stripe_disconnect('acct_a');
select ok(public.platform_ok(), 'lo que se cobraba con una cuenta desconectada no es un aviso perdido');
select public.stripe_save_account(pg_temp.id(5, 1), 'acct_b');
select ok(public.platform_ok(), 'tampoco al conectar otra cuenta');
insert into public.payments (gym_id, profile_id, plan_name, amount_cents, status, method, stripe_intent, status_at)
values (pg_temp.id(5, 1), pg_temp.id(2, 1), 'Libre', 5000, 'processing', 'sepa_debit', 'pi_2', now() - interval '16 days');
select ok(not public.platform_ok(), 'los pagos de la cuenta nueva sí se vigilan');

select hasnt_function('public', 'backup_dump', 'nadie prepara la copia entera en memoria');

-- Los correos de aviso ------------------------------------------------------------
update public.payments set status = 'failed';
delete from private.alerts;
delete from private.alert_state;
-- Los avisos, por orden: de qué hablan y, entre paréntesis, lo que sigue sin arreglar.
create function pg_temp.alerts() returns text language sql as $$
  select coalesce(string_agg(kind || ' ' || array_to_string(problems, ',')
    || case when still <> '{}' then ' (' || array_to_string(still, ',') || ')' else '' end
    || case when last then ', el último' else '' end, '; ' order by id), '')
  from private.alerts where kind <> 'test' and problems <> '{}';
$$;
create function pg_temp.told() returns text language sql as $$
  select coalesce(string_agg(problem || case when ok_since is null then '' else ' bien' end, ', ' order by problem), '')
  from private.alert_state;
$$;
-- Las últimas comprobaciones de la web, de la más reciente a la más antigua.
create function pg_temp.web(variadic p_ok boolean[]) returns void language sql as $$
  delete from private.web_checks;
  insert into private.web_checks (at, ok)
  select now() - (n - 1) * interval '10 minutes', p_ok[n] from generate_subscripts(p_ok, 1) n;
$$;
-- Aquí el tiempo no pasa: la siguiente vuelta, diez minutos después, se hace atrasando lo apuntado.
create function pg_temp.later() returns void language sql as $$
  update private.alert_state set ok_since = ok_since - interval '10 minutes';
  select private.watch_health();
$$;

select is(private.health_problems(), '{}', 'ahora no falla nada');
select pg_temp.web(false, false, true);
select is(private.health_problems(), array['web'], 'cada fallo tiene su nombre');
select private.watch_health();
select is(pg_temp.alerts(), '', 'sin la dirección de la función no se avisa por correo');
update private.monitor set alert_url = 'https://demo.test/functions/v1/health-alert';
select private.watch_health();
select is(pg_temp.alerts(), 'down web', 'con ella, sale un aviso');
select is((select count(*)::int from net.http_request_queue where method = 'POST' and url = 'https://demo.test/functions/v1/health-alert'),
  1, 'y se llama a la función que lo manda');
select pg_temp.later();
select is(pg_temp.alerts(), 'down web', 'de lo mismo no se avisa dos veces');
select is((select count(*)::int from net.http_request_queue where url = 'https://demo.test/functions/v1/health-alert'),
  2, 'pero mientras no salga se vuelve a llamar a la función');
insert into private.backups (at, bytes) values (now() - interval '40 hours', 1);
select pg_temp.later();
select is(pg_temp.alerts(), 'down web; down backup (web)', 'un fallo nuevo se avisa, y se recuerda el que sigue');

-- La web va y viene.
select pg_temp.web(true, false, false);
select pg_temp.later();
select is(pg_temp.told(), 'backup, web bien', 'la web responde una vez: se espera a la siguiente comprobación');
select pg_temp.web(false, true, false);
select is(private.health_problems(), array['backup'], 'si falla la siguiente, es un fallo suelto');
select pg_temp.later();
select is(pg_temp.told(), 'backup, web', 'pero no se da por arreglada');
select pg_temp.web(true, false, true);
select pg_temp.later();
select is(pg_temp.alerts(), 'down web; down backup (web)', 'ni se escribe nada entretanto');
select pg_temp.web(true, true, false);
select pg_temp.later();
select is(pg_temp.alerts(), 'down web; down backup (web); up web (backup)', 'con dos buenas seguidas se dice que ya responde, y lo que queda');
insert into private.backups (at, bytes) values (now(), 1);
select pg_temp.later();
select pg_temp.later();
select is(pg_temp.alerts(), 'down web; down backup (web); up web (backup); up backup', 'y cuando no queda nada, también');
select is(pg_temp.told(), '', 'se empieza de cero');

-- Como mucho ocho al día, sin contar las pruebas del panel.
insert into private.alerts (kind, sent_at) select k, now() from unnest(array['down', 'down', 'down', 'test', 'test', 'test']) k;
select pg_temp.web(false, false);
delete from private.backups where at > now() - interval '30 hours';
select pg_temp.later();
select is(pg_temp.alerts(), 'down web; down backup (web); up web (backup); up backup; down backup,web, el último', 'el octavo dice que es el último');
select pg_temp.web(true, true);
select pg_temp.later();
select pg_temp.later();
select is(pg_temp.told(), 'backup, web bien', 'el noveno no sale, pero queda apuntado');
update private.alerts set created_at = now() - interval '25 hours' where problems = '{}';
select pg_temp.later();
select is((select kind || ' ' || array_to_string(problems, ',') || ' (' || array_to_string(still, ',') || ')' from private.alerts order by id desc limit 1),
  'up web (backup)', 'y sale cuando vuelve a caber');

-- Recogerlos y apuntar si han salido.
delete from private.alerts;
delete from private.alert_state;
insert into private.alerts (kind, problems, created_at) values
  ('down', '{web}', now() - interval '2 minutes'), ('up', '{web}', now() - interval '1 minute'), ('down', '{jobs}', now() - interval '25 hours');
set local role authenticated;
select throws_ok($$select public.take_alerts()$$, '42501', null, 'los avisos pendientes solo los recoge el servidor');
select throws_ok($$select public.alert_result(1, true)$$, '42501', null, 'y solo él apunta si han salido');
set local role service_role;
select is(public.take_alerts(), '{"to": [], "alerts": []}'::jsonb, 'sin nadie a quien escribir no se recoge nada');
reset role;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values (pg_temp.id(1, 2), 'u2@t.test', null, jsonb_build_object('full_name', 'Persona 2'));
insert into public.platform_admins values (pg_temp.id(1, 1)), (pg_temp.id(1, 2));
create temp table taken as select public.take_alerts() as t;
select is((select t -> 'to' from taken), '["u1@t.test"]'::jsonb, 'se escribe a quien lleva la plataforma, al correo que ha confirmado');
select is((select jsonb_path_query_array(t, '$.alerts[*].kind') from taken), '["down", "up"]'::jsonb, 'lo pendiente del último día, por orden');
select is(public.take_alerts() -> 'alerts', '[]'::jsonb, 'lo que ya ha recogido una llamada no lo recoge otra');
update private.alerts set taken_at = now() - interval '6 minutes';
select is(jsonb_array_length(public.take_alerts() -> 'alerts'), 2, 'salvo que pasen cinco minutos sin saber de ella');
select public.alert_result((select min(id) from private.alerts), false);
select is((select tries || ' ' || (taken_at is null) from private.alerts order by id limit 1), '1 true', 'un rechazo se apunta y se vuelve a ofrecer');
select is(public.take_alerts() #>> '{alerts,0,tries}', '1', 'con los intentos que lleva');
select public.alert_result((select min(id) from private.alerts), true);
select public.alert_result((select min(id) from private.alerts), false);
select is((select tries || ' ' || (sent_at is not null) from private.alerts order by id limit 1), '1 true', 'lo que ha salido ya no cambia');

-- Un aviso que no consigue salir.
select pg_temp.web(true, true);
insert into private.backups (at, bytes) values (now(), 1);
select ok(public.platform_ok(), 'un aviso que espera desde hace poco no es un fallo');
update private.alerts set created_at = now() - interval '31 minutes' where kind = 'up';
select is(private.health_problems(), array['alerts'], 'media hora sin salir, sí');
select ok(not public.platform_ok(), 'y de ese avisa GitHub');
select private.watch_health();
select is((select count(*)::int from private.alerts), 3, 'porque otro correo tampoco saldría');
update private.alerts set created_at = now() - interval '25 hours' where kind = 'up';
select ok(public.platform_ok(), 'al día siguiente se da por perdido');
insert into private.alert_state (problem) values ('web');
update private.monitor set alert_url = null;
select private.watch_health();
select is(pg_temp.told(), '', 'al quitar la dirección se olvida lo avisado: al ponerla se empieza de cero');

select is((select schedule from cron.job where jobname = 'watch-health'), '3-59/10 * * * *', 'se mira cada 10 minutos, tres después de pedir la web');
select ok((select command like '%private.alerts%' from cron.job where jobname = 'clean-monitor'), 'los avisos antiguos se borran');
select ok(not exists (select 1 from private.backup_tables() t where t in ('private.alerts'::regclass, 'private.alert_state'::regclass)),
  'y no van en la copia de seguridad');

select * from finish();
rollback;
