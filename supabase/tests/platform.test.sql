begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(47);

-- Dos gimnasios. 1 administra A, 2 y 3 son atletas de A y 4 lleva la plataforma.
truncate public.gyms, public.platform_admins, public.platform_docs, public.platform_roadmap, private.web_checks, private.app_errors, private.monitor cascade;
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
from generate_series(1, 4) n;
insert into platform_admins values (pg_temp.id(1, 4));
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'A', 'box-a'), (pg_temp.id(5, 2), 'B', 'box-b');
insert into profiles (id, user_id, gym_id, email, full_name, role, status)
select pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, 1), 'u' || n || '@t.test', 'Persona ' || n,
  (case n when 1 then 'admin' else 'athlete' end)::member_role, 'active' from generate_series(1, 3) n;
insert into plans (gym_id, id, name, kind, price_cents) values (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Libre', 'monthly', 5000);
insert into memberships (id, profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on)
select pg_temp.id(8, n), pg_temp.id(2, n), pg_temp.id(4, 1), 'Libre', 'monthly', 5000, current_date - 20, current_date + 10 from generate_series(2, 3) n;
insert into class_types (gym_id, id, name, color) values (pg_temp.id(5, 1), pg_temp.id(3, 1), 'WOD', '#112233');
-- Una clase hace dos días, otra hace diez y otra mañana.
insert into class_sessions (gym_id, id, class_type_id, starts_at, duration_min, capacity)
select pg_temp.id(5, 1), pg_temp.id(6, n), pg_temp.id(3, 1), now() + d * interval '1 day', 60, 5
from (values (1, -2), (2, -10), (3, 1)) v (n, d);
insert into bookings (session_id, profile_id, membership_id, status) values
  (pg_temp.id(6, 1), pg_temp.id(2, 2), pg_temp.id(8, 2), 'attended'),
  (pg_temp.id(6, 1), pg_temp.id(2, 3), pg_temp.id(8, 3), 'late_cancelled'),
  (pg_temp.id(6, 2), pg_temp.id(2, 2), pg_temp.id(8, 2), 'attended'),
  (pg_temp.id(6, 2), pg_temp.id(2, 3), pg_temp.id(8, 3), 'booked'),
  (pg_temp.id(6, 3), pg_temp.id(2, 2), pg_temp.id(8, 2), 'booked');
insert into platform_roadmap (title, phase, status, position) values ('Precio', 'Antes de vender', 'waiting', 0);
insert into platform_docs (slug, section, title, position, html, hash) values ('interno', 'Técnica', 'Interno', 0, '<p>Secreto</p>', 'x');

-- La web: tres comprobaciones buenas, una mala y un hueco de otras seis.
delete from private.backups;
insert into private.web_checks (at, ok, detail) values
  (now() - interval '100 minutes', true, 'HTTP 200'), (now() - interval '90 minutes', false, 'HTTP 503'),
  (now() - interval '20 minutes', true, 'HTTP 200'), (now() - interval '10 minutes', true, 'HTTP 200');

set local role authenticated;

-- Quien no lleva la plataforma no ve nada, tampoco si administra un gimnasio ---
select pg_temp.login(1);
select throws_ok($$select platform_status()$$, 'not_allowed', 'el estado es de la plataforma');
select is((select count(*)::int from platform_usage()), 0, 'el uso, también');
select is((select count(*)::int from platform_docs), 0, 'la documentación, también');
select is((select count(*)::int from platform_roadmap), 0, 'y el roadmap');
select throws_ok($$select clear_error(gen_random_uuid())$$, 'not_allowed', 'y borrar fallos');
select throws_ok($$select * from private.app_errors$$, '42501', null, 'los fallos no se leen directamente');
set local role anon;
select throws_ok($$select * from public.platform_docs$$, '42501', null, 'sin sesión no hay documentación');
select throws_ok($$select public.platform_status()$$, '42501', null, 'ni estado');
select throws_ok($$select public.report_error('x', '/', 'web', '1')$$, '42501', null, 'ni se apuntan fallos');
select throws_ok($$select public.backup_done(1)$$, '42501', null, 'ni copias de seguridad');
set local role authenticated;

-- Apuntar un fallo ----------------------------------------------------------
select lives_ok($$select report_error('Falla ana@box.test en https://x.test/invite/abc, id 10000000-0000-4000-8000-000000000001, tel. 612 34 56 78', '/class/[id]', 'web', '1.0.0')$$, 'cualquiera con sesión apunta un fallo');
select report_error('Falla ana@box.test en https://x.test/invite/abc, id 10000000-0000-4000-8000-000000000001, tel. 612 34 56 78', '/class/[id]', 'web', '1.0.0');
select throws_ok($$select report_error('x', '/', 'nevera', '1')$$, '23514', null, 'solo de una plataforma conocida');
select report_error('Fallo ' || chr(65 + n / 26) || chr(65 + n % 26), '/', 'web', '1.0.0') from generate_series(1, 150) n;

-- Quien la lleva ve cifras ---------------------------------------------------
select pg_temp.login(4);
select is(jsonb_array_length(platform_status() -> 'errors'), 50, 'se enseñan 50 fallos');
reset role;
select is((select count(*)::int from private.app_errors), 100, 'y se guardan 100 distintos al día');
select is((select message from private.app_errors where screen = '/class/[id]'),
  'Falla (correo) en (enlace) id (id), tel. (número)', 'sin datos personales');
select is((select times from private.app_errors where screen = '/class/[id]'), 2, 'los repetidos se cuentan');
delete from private.app_errors where screen = '/';
set local role authenticated;
select lives_ok($$select clear_error((platform_status() -> 'errors' -> 0 ->> 'id')::uuid)$$, 'un fallo resuelto se quita');
select is(platform_status() -> 'errors', '[]'::jsonb, 'y ya no sale');

select is(platform_status() -> 'web' ->> 'ok', 'true', 'la última comprobación');

-- Las copias de seguridad ------------------------------------------------------
select throws_ok($$select * from private.backup_tables()$$, '42501', null, 'ni quien lleva la plataforma puede llevarse una copia');
select throws_ok($$select backup_done(1)$$, '42501', null, 'ni apuntar que se ha hecho');
select is(platform_status() -> 'backup', 'null'::jsonb, 'sin copias, se dice');
set local role service_role;
select backup_done(1234);
reset role;
select ok('public.gyms'::regclass in (select private.backup_tables()) and 'public.platform_docs'::regclass not in (select private.backup_tables()),
  'la copia lleva los gimnasios y no la documentación');
set local role authenticated;
select is(platform_status() -> 'backup' ->> 'bytes', '1234', 'la última copia');

select is((select array[sum((d ->> 'done')::int), sum((d ->> 'ok')::int)] from jsonb_array_elements(platform_status() -> 'days') d),
  array[4, 3]::bigint[], 'las hechas y las buenas');
select ok((select sum((d ->> 'expected')::int) between 10 and 11 from jsonb_array_elements(platform_status() -> 'days') d),
  'y las que tocaban, con el hueco');
select is((select title from platform_docs), 'Interno', 'lee la documentación');
select throws_ok($$delete from platform_docs$$, '42501', null, 'pero no la cambia desde la app');

select is((select status from platform_roadmap), 'waiting', 'lee el roadmap');
select throws_ok($$update platform_roadmap set status = 'done'$$, '42501', null, 'y tampoco lo cambia');

select results_eq($$select name, members, new_members, training, classes_ahead, weeks from platform_usage()$$,
  $$values ('A', 2, 2, 1, 1, array[0, 0, 0, 0, 0, 0, 2, 1]), ('B', 0, 0, 0, 0, array[0, 0, 0, 0, 0, 0, 0, 0])$$, 'el uso de cada gimnasio, sin contar a quien administra');
reset role;
update profiles set role = 'coach' where id = pg_temp.id(2, 2);
update profiles set status = 'blocked' where id = pg_temp.id(2, 3);
set local role authenticated;
select is((select members from platform_usage() where name = 'A'), 0, 'tampoco cuentan entrenadores ni cuentas bloqueadas');

-- Los cobros, en cifras -------------------------------------------------------
reset role;
update gyms set online_payments = true where id = pg_temp.id(5, 1);
insert into gym_payment_accounts (gym_id, stripe_account, connected_at) values (pg_temp.id(5, 1), 'acct_a', now() - interval '90 days');
insert into subscriptions (gym_id, profile_id, plan_id, plan_name, price_cents, status, renews_on, stripe_subscription) values
  (pg_temp.id(5, 1), pg_temp.id(2, 2), pg_temp.id(4, 1), 'Libre', 5000, 'active', current_date + 20, 'sub_2'),
  (pg_temp.id(5, 1), pg_temp.id(2, 3), pg_temp.id(4, 1), 'Libre', 5000, 'past_due', current_date - 5, 'sub_3'),
  (pg_temp.id(5, 1), pg_temp.id(2, 3), pg_temp.id(4, 1), 'Libre', 5000, 'canceled', current_date - 40, 'sub_0');
insert into payments (gym_id, profile_id, plan_name, amount_cents, status, stripe_intent, status_at) values
  (pg_temp.id(5, 1), pg_temp.id(2, 2), 'Libre', 5000, 'processing', 'pi_1', now() - interval '2 days'),
  (pg_temp.id(5, 1), pg_temp.id(2, 3), 'Libre', 5000, 'processing', 'pi_2', now() - interval '30 days'),
  (pg_temp.id(5, 1), pg_temp.id(2, 3), 'Libre', 5000, 'paid', 'pi_3', now() - interval '30 days');
-- Un pago que se quedó en curso con una cuenta anterior no cuenta: ya no llegan avisos de ella.
insert into payments (gym_id, profile_id, plan_name, amount_cents, status, stripe_intent, created_at, status_at)
values (pg_temp.id(5, 1), pg_temp.id(2, 2), 'Libre', 5000, 'processing', 'pi_0', now() - interval '120 days', now() - interval '120 days');
set local role authenticated;
select is(platform_status() -> 'payments', '{"gyms": 1, "subscriptions": 2, "processing": 2, "late": 1, "stale": 1}'::jsonb,
  'los cobros: centros que cobran, cuotas vivas, pagos en curso y lo que se ha quedado a medias');

-- Vigilar la web --------------------------------------------------------------
reset role;
select private.check_web();
select is((select count(*)::int from private.web_checks where request_id is not null), 0, 'sin dirección no se comprueba nada');
insert into private.web_checks (at, request_id) values (now() - interval '5 minutes', -1);
select private.read_web_checks();
select is((select detail from private.web_checks where at = now() - interval '5 minutes' and not ok), 'Sin respuesta', 'una petición perdida cuenta como fallo');

-- Los correos de aviso --------------------------------------------------------
delete from private.alerts;
set local role authenticated;
select is(platform_status() -> 'alerts', '{"on": false, "last_at": null, "waiting": 0, "stuck": 0}'::jsonb,
  'sin la dirección de la función que los manda, los correos de aviso están apagados');
select throws_ok($$select test_alert()$$, 'email_unavailable', 'y no se pueden probar');
reset role;
insert into private.monitor (web_url, alert_url) values ('https://demo.test', 'https://demo.test/functions/v1/health-alert');
set local role anon;
select throws_ok($$select public.test_alert()$$, '42501', null, 'sin sesión no se pide un correo de prueba');
set local role authenticated;
select pg_temp.login(1);
select throws_ok($$select test_alert()$$, 'not_allowed', 'ni administrando un gimnasio');
select pg_temp.login(4);
select lives_ok($$select test_alert()$$, 'quien lleva la plataforma, sí');
select test_alert();
select test_alert();
select throws_ok($$select test_alert()$$, 'alert_limit', 'tres al día como mucho');
select is(platform_status() -> 'alerts', '{"on": true, "last_at": null, "waiting": 3, "stuck": 0}'::jsonb, 'el panel cuenta los que esperan');
reset role;
select is((select count(*)::int from net.http_request_queue where method = 'POST' and url = 'https://demo.test/functions/v1/health-alert'),
  3, 'cada prueba llama a la función que manda el correo');
set local role service_role;
select is(public.take_alerts() -> 'to', '["u4@t.test"]'::jsonb, 'que lo recoge con la clave secreta, para quien lleva la plataforma');
reset role;
select public.alert_result((select min(id) from private.alerts), true);
update private.alerts set created_at = now() - interval '40 minutes' where id = (select max(id) from private.alerts);
set local role authenticated;
select is((platform_status() -> 'alerts') - 'last_at'::text, '{"on": true, "waiting": 2, "stuck": 1}'::jsonb, 'y dice si alguno no consigue salir');
select is(platform_status() -> 'alerts' ->> 'last_at', to_jsonb(now()) #>> '{}', 'y cuándo salió el último');
select ok(platform_status()::text !~ 't\.test', 'sin la dirección de nadie');
reset role;

select * from finish();
rollback;
