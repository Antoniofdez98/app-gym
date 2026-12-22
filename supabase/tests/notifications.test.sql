begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(40);

-- Gimnasio A con administradora (1), atletas (2, 3, 4) y gimnasio B con la suya (5).
truncate public.gyms, public.platform_admins, private.push_devices cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.token(n int) returns text language sql as $$ select 'ExponentPushToken[movil-' || n || ']'; $$;
-- Lo que hay en la cola para el móvil de alguien, y vaciarla.
create function pg_temp.queued(n int) returns text language sql security definer set search_path = '' as $$
  select string_agg(title, ' | ' order by id) from private.push_queue where token = 'ExponentPushToken[movil-' || n || ']';
$$;
create function pg_temp.flush() returns void language sql security definer as $$ delete from private.push_queue; $$;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select pg_temp.id(1, n), 'u' || n || '@t.test', now(), jsonb_build_object('full_name', 'Persona ' || n)
from generate_series(1, 6) n;
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'Box A', 'box-a'), (pg_temp.id(5, 2), 'Box B', 'box-b');
insert into profiles (id, user_id, gym_id, email, full_name, role, status)
select pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, case n when 5 then 2 else 1 end), 'u' || n || '@t.test', 'Persona ' || n,
  (case when n in (1, 5) then 'admin' else 'athlete' end)::member_role, 'active'
from generate_series(1, 5) n;
insert into plans (gym_id, id, name, kind, price_cents) values (pg_temp.id(5, 1), pg_temp.id(4, 1), 'Libre', 'monthly', 5000);
insert into memberships (profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on)
select pg_temp.id(2, n), pg_temp.id(4, 1), 'Libre', 'monthly', 5000, current_date - 1, current_date + 40 from generate_series(1, 4) n;
insert into class_types (gym_id, id, name, color) values (pg_temp.id(5, 1), pg_temp.id(3, 1), 'WOD', '#112233');
-- 1: 1 plaza, mañana · 2: 5 plazas, pasado mañana · 3: dentro de 30 minutos
insert into class_sessions (gym_id, id, class_type_id, starts_at, duration_min, capacity)
select pg_temp.id(5, 1), pg_temp.id(6, n), pg_temp.id(3, 1), at, 60, cap from (values
  (1, ((now() at time zone 'Europe/Madrid')::date + 1 + time '19:00') at time zone 'Europe/Madrid', 1),
  (2, ((now() at time zone 'Europe/Madrid')::date + 2 + time '19:00') at time zone 'Europe/Madrid', 5),
  (3, now() + interval '30 minutes', 5)) v (n, at, cap);

-- Móviles --------------------------------------------------------------------
set local role authenticated;
select throws_ok($$select register_device(pg_temp.token(1))$$, 'not_allowed', 'sin cuenta no se registra un móvil');
select pg_temp.login(5);
select register_device(pg_temp.token(5));
select pg_temp.login(1);
select lives_ok($$select register_device(pg_temp.token(1))$$, 'la app registra su móvil');
select throws_ok($$select register_device('otra cosa')$$, '23514', null, 'pero no cualquier texto');
select throws_ok('select * from private.push_devices', '42501', null, 'los móviles no se pueden leer');
select throws_ok('select * from private.push_queue', '42501', null, 'ni los avisos pendientes');
select throws_ok($$select private.notify(pg_temp.id(2, 2), 'x', 'x', 'x', '/')$$, '42501', null, 'ni mandar avisos a mano');
select throws_ok($$select private.push_tick()$$, '42501', null, 'ni forzar el envío');
select pg_temp.login(3);
select register_device(pg_temp.token(3));
select pg_temp.login(2);
select register_device(pg_temp.token(2));

-- Lista de espera ------------------------------------------------------------
select is(book_class(pg_temp.id(6, 1))::text, 'booked', 'una atleta ocupa la plaza');
select pg_temp.login(3);
select is(book_class(pg_temp.id(6, 1))::text, 'waitlisted', 'otra espera');
select is(pg_temp.queued(3), null, 'reservar no avisa de nada');
select pg_temp.login(2);
select cancel_booking(id) from bookings where session_id = pg_temp.id(6, 1);
select is(pg_temp.queued(3), 'Tienes plaza: WOD, mañana a las 19:00', 'quien entra desde la lista de espera recibe el aviso');
select is(pg_temp.queued(2), null, 'quien cancela, no');
select is(pg_temp.queued(5), null, 'ni nadie de otro gimnasio');

-- El personal quita a alguien o anula la clase --------------------------------
select pg_temp.flush();
select book_class(pg_temp.id(6, 2));
select pg_temp.login(3);
select book_class(pg_temp.id(6, 2));
select pg_temp.login(1);
select cancel_booking(id) from bookings where session_id = pg_temp.id(6, 2) and profile_id = pg_temp.id(2, 2);
select matches(pg_temp.queued(2), '^Ya no estás en WOD, el ', 'a quien quita el personal se le avisa');
select cancel_session(pg_temp.id(6, 2));
select matches(pg_temp.queued(3), '^Clase anulada: WOD, ', 'anular la clase avisa a quien iba');
select unalike(pg_temp.queued(2), '%anulada%', 'y no a quien ya no estaba');

-- Preferencias -----------------------------------------------------------------
select pg_temp.flush();
select pg_temp.login(3);
select lives_ok($$update profiles set notifications_off = '{waitlist}' where id = pg_temp.id(2, 3)$$, 'cada persona elige sus avisos');
select throws_ok($$update profiles set notifications_off = '{otro}' where id = pg_temp.id(2, 3)$$, '23514', null, 'de los que hay');
select cancel_booking(id) from bookings where session_id = pg_temp.id(6, 1);
select pg_temp.login(2);
select book_class(pg_temp.id(6, 1));
select pg_temp.login(3);
select book_class(pg_temp.id(6, 1));
select pg_temp.login(2);
select cancel_booking(id) from bookings where session_id = pg_temp.id(6, 1);
select is(pg_temp.queued(3), null, 'un aviso apagado no se manda');

-- Altas -------------------------------------------------------------------------
select pg_temp.login(6);
select register_device(pg_temp.token(6));
select join_gym('box-a');
select is(pg_temp.queued(1), 'Nueva alta por aceptar', 'quien administra se entera de la solicitud');
select is(pg_temp.queued(5), null, 'quien administra otro gimnasio, no');
select pg_temp.login(1);
select update_member(id, 'athlete', 'active') from profiles where user_id = pg_temp.id(1, 6);
select is(pg_temp.queued(6), 'Ya estás dentro de Box A', 'y la persona, de que la han aceptado');

-- Recordatorios -------------------------------------------------------------------
reset role;
select pg_temp.flush();
create function pg_temp.remind(p_start text, p_deadline int) returns text language sql as $$
  select to_char(private.reminder_time(p_start::timestamp at time zone 'Europe/Madrid', p_deadline, 'Europe/Madrid')
    at time zone 'Europe/Madrid', 'DD HH24:MI');
$$;
select is(pg_temp.remind('2027-03-10 19:00', 120), '10 16:00', 'se recuerda una hora antes de que acabe el plazo');
select is(pg_temp.remind('2027-03-10 07:00', 120), '09 20:00', 'la clase de primera hora, la tarde anterior');
select is(pg_temp.remind('2027-03-10 11:00', 120), '10 08:00', 'nunca antes de las ocho');
-- A quien va; no a quien espera.
insert into bookings (session_id, profile_id, membership_id, status)
select pg_temp.id(6, 3), profile_id, id, case profile_id when pg_temp.id(2, 2) then 'booked' else 'waitlisted' end::booking_status
from memberships where profile_id in (pg_temp.id(2, 2), pg_temp.id(2, 3));
select private.queue_reminders();
select matches(pg_temp.queued(2), '^WOD, (hoy|mañana) a las ', 'recuerda la clase a quien tiene plaza');
select is(pg_temp.queued(3), null, 'y no a quien espera');
select private.queue_reminders();
select is((select count(*)::int from private.push_queue), 1, 'una sola vez');

-- Envío: aquí Expo es una tabla, y las respuestas se escriben a mano ---------------
create temp table posts (id bigint generated always as identity (start with 900000001), path text, body jsonb);
create or replace function private.expo_post(p_path text, p_body jsonb) returns bigint language sql as $$
  insert into pg_temp.posts (path, body) values (p_path, p_body) returning id;
$$;
create function pg_temp.reply(p_status int, p_content text) returns void language sql as $$
  insert into net._http_response (id, status_code, content) select max(id), p_status, p_content from pg_temp.posts;
$$;
select private.notify(pg_temp.id(2, 3), 'x', 'Segundo', 'x', '/');
select private.push_tick();
select is((select jsonb_path_query_array(body, '$[*].to') from posts), jsonb_build_array(pg_temp.token(2), pg_temp.token(3)), 'manda la cola en una petición');
select is((select body #>> '{0,data,gym}' from posts), pg_temp.id(5, 1)::text, 'con el gimnasio, para abrirlo al tocar');
select private.push_tick();
select is((select count(*)::int from posts), 1, 'mientras espera la respuesta no repite');
select pg_temp.reply(200, '{"data":[{"status":"ok","id":"r-1"},{"status":"error","message":"x","details":{"error":"DeviceNotRegistered"}}]}');
select private.push_tick();
select is((select count(*)::int from private.push_queue), 0, 'con la respuesta, la cola queda vacía');
select is((select array_agg(token) from private.push_devices where token in (pg_temp.token(2), pg_temp.token(3))), array[pg_temp.token(2)],
  'y se olvida el móvil que ya no tiene la app');
update private.push_receipts set created_at = now() - interval '20 minutes';
select private.push_tick();
select is((select body from posts where path = 'getReceipts'), '{"ids":["r-1"]}', 'al cuarto de hora pregunta si se entregó');
select pg_temp.reply(200, '{"data":{"r-1":{"status":"error","message":"x","details":{"error":"DeviceNotRegistered"}}}}');
select private.push_tick();
select is((select count(*)::int from private.push_devices where token = pg_temp.token(2)), 0, 'y olvida también el que rechaza Apple o Google');

-- Fallos.
truncate posts;
select private.notify(pg_temp.id(2, 1), 'x', 'Uno', 'x', '/'), private.notify(pg_temp.id(2, 5), 'x', 'Dos', 'x', '/');
select private.push_tick();
select pg_temp.reply(503, 'caído');
update private.push_queue set sent_at = now() - interval '3 minutes';
select private.push_tick();
select is((select count(*)::int from posts), 2, 'si Expo falla, se vuelve a intentar');
select pg_temp.reply(400, '{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS"}]}');
select private.push_tick();
select is((select count(*)::int from posts), 4, 'y si rechaza la tanda, se repite de uno en uno');
update private.push_queue set expires_at = now(), request_id = null;
select private.push_tick();
select is((select count(*)::int from private.push_queue), 0, 'lo caducado no se manda');

-- Cerrar sesión -----------------------------------------------------------------
insert into auth.sessions (id, user_id) values (pg_temp.id(9, 1), pg_temp.id(1, 1));
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, 1), 'role', 'authenticated',
  'session_id', pg_temp.id(9, 1))::text, true);
select register_device(pg_temp.token(1));
select private.notify(pg_temp.id(2, 1), 'x', 'Privado', 'x', '/');
delete from auth.sessions where id = pg_temp.id(9, 1);
truncate posts;
select private.push_tick();
select is((select count(*)::int from posts), 0, 'con la sesión cerrada, el móvil no recibe nada');
select pg_temp.login(5);
select register_device(pg_temp.token(1));
select is(pg_temp.queued(1), null, 'y otra cuenta en ese móvil no hereda los avisos');

select * from finish();
rollback;
