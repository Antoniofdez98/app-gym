begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(146);

-- Dos gimnasios, A y B. Administran 1 (A) y 2 (B); 3 es atleta de A; 4 lleva la plataforma.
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
from generate_series(1, 4) n;
insert into platform_admins values (pg_temp.id(1, 4));
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'A', 'box-a'), (pg_temp.id(5, 2), 'B', 'box-b');
insert into profiles (id, user_id, gym_id, email, full_name, role, status) values
  (pg_temp.id(2, 1), pg_temp.id(1, 1), pg_temp.id(5, 1), 'u1@t.test', 'Persona 1', 'admin', 'active'),
  (pg_temp.id(2, 2), pg_temp.id(1, 2), pg_temp.id(5, 2), 'u2@t.test', 'Persona 2', 'admin', 'active'),
  (pg_temp.id(2, 3), pg_temp.id(1, 3), pg_temp.id(5, 1), 'u3@t.test', 'Persona 3', 'athlete', 'active');
insert into plans (gym_id, id, name, kind, price_cents)
select pg_temp.id(5, n), pg_temp.id(4, n), 'Libre', 'monthly', 5000 from generate_series(1, 2) n;
insert into class_types (gym_id, id, name, color)
select pg_temp.id(5, n), pg_temp.id(3, n), 'WOD', '#112233' from generate_series(1, 2) n;
insert into class_sessions (gym_id, id, class_type_id, starts_at, duration_min, capacity)
select pg_temp.id(5, n), pg_temp.id(6, n), pg_temp.id(3, n), now() + interval '1 day', 60, 5 from generate_series(1, 2) n;
insert into wods (gym_id, id, day, title, description, score_type, published)
select pg_temp.id(5, n), pg_temp.id(7, n), current_date, 'Fran', '', 'time', true from generate_series(1, 2) n;
insert into memberships (id, profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on)
values (pg_temp.id(8, 1), pg_temp.id(2, 3), pg_temp.id(4, 1), 'Libre', 'monthly', 5000, current_date - 1, current_date + 20);
insert into bookings (id, session_id, profile_id, membership_id, status)
values (pg_temp.id(9, 1), pg_temp.id(6, 1), pg_temp.id(2, 3), pg_temp.id(8, 1), 'booked');
insert into workout_plans (id, profile_id, options, sessions) values
  (pg_temp.id(7, 5), pg_temp.id(2, 3), '{}', '[]'), (pg_temp.id(7, 6), pg_temp.id(2, 2), '{}', '[]');
insert into member_imports (gym_id, email, full_name) values (pg_temp.id(5, 1), 'importada@t.test', 'Importada');
insert into member_invites (gym_id, email, token_hash) values (pg_temp.id(5, 1), 'invitada@t.test', 'huella');
insert into announcements (gym_id, id, title, visible_until) values (pg_temp.id(5, 1), pg_temp.id(7, 7), 'Festivo en A', current_date + 1);
insert into personal_records (profile_id, exercise, score_type, score, day) values (pg_temp.id(2, 3), 'fran', 'time', 200, current_date);

create function pg_temp.logo(w int, h int) returns text language sql as $$
  select 'data:image/png;base64,' || replace(encode(decode('89504e470d0a1a0a0000000d49484452'
    || lpad(to_hex(w), 8, '0') || lpad(to_hex(h), 8, '0') || repeat('00', 30), 'hex'), 'base64'), E'\n', '');
$$;
insert into gym_logos values (pg_temp.id(5, 1), pg_temp.logo(100, 50));

set local role authenticated;

-- Quien administra B no ve ni toca nada de A ---------------------------------
select pg_temp.login(2);
select is((select array_agg(name) from gyms), array['B'], 'solo ve su gimnasio');
select is((select array_agg(gym_id) from profiles), array[pg_temp.id(5, 2)], 'solo sus socios');
select is((select count(*)::int from plans), 1, 'solo sus tarifas');
select is((select count(*)::int from class_types), 1, 'solo sus actividades');
select is((select count(*)::int from class_sessions), 1, 'solo sus clases');
select is((select count(*)::int from wods), 1, 'solo sus WOD');
select is_empty('select * from memberships', 'ninguna tarifa contratada ajena');
select is_empty('select * from bookings', 'ninguna reserva ajena');
select is_empty('select * from member_imports', 'ningún socio importado por A');
select is_empty('select id from member_invites', 'ninguna invitación de A');
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'x@t.test')$$, 'not_allowed', 'ni invita a nadie allí');
select is_empty('select * from announcements', 'ningún aviso de A');
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'X', '', current_date + 1)$$, 'not_allowed', 'ni publica allí');
select throws_ok($$select remove_announcement(pg_temp.id(7, 7))$$, 'not_allowed', 'ni los borra');
select is_empty('select * from personal_records', 'ninguna marca ajena');
select is_empty($$select * from get_consistency(pg_temp.id(2, 3))$$, 'ni la constancia de un socio de A');
select is_empty($$select * from get_renewals(pg_temp.id(5, 1))$$, 'ni a quién toca renovar en A');
select throws_ok($$select renew_memberships(pg_temp.id(5, 1), array[pg_temp.id(2, 3)])$$, 'not_allowed', 'ni lo renueva');
select is_empty($$select * from get_sessions(pg_temp.id(5, 1))$$, 'ni el calendario de A');
select is_empty($$select * from get_attendees(pg_temp.id(6, 1))$$, 'ni sus asistentes');
select is_empty($$select * from get_memberships(pg_temp.id(2, 3))$$, 'ni las tarifas de sus socios');
select throws_ok($$select book_class(pg_temp.id(6, 1))$$, 'not_allowed', 'no reserva en A');
select throws_ok($$select book_class(pg_temp.id(6, 2), pg_temp.id(2, 3))$$, 'member_not_active', 'no apunta en B a un socio de A');
select throws_ok($$select cancel_booking(pg_temp.id(9, 1))$$, 'not_allowed', 'no cancela reservas de A');
select throws_ok($$select set_attendance(pg_temp.id(9, 1), 'attended')$$, 'not_allowed', 'no pasa lista en A');
select throws_ok($$select cancel_session(pg_temp.id(6, 1))$$, 'not_allowed', 'no anula clases de A');
select throws_ok($$select update_member(pg_temp.id(2, 3), 'admin', 'active')$$, 'not_allowed', 'no cambia socios de A');
select throws_ok($$select assign_membership(pg_temp.id(2, 3), pg_temp.id(4, 2), current_date, true)$$, 'not_allowed', 'no asigna tarifas a socios de A');
select throws_ok($$select assign_membership(pg_temp.id(2, 2), pg_temp.id(4, 1), current_date, true)$$, 'plan_not_found', 'no usa tarifas de A');
select throws_ok($$select create_session(pg_temp.id(3, 1), current_date + 1, '10:00', 60, 5)$$, 'not_allowed', 'no crea clases en A');
select throws_ok($$insert into plans (gym_id, name, kind, price_cents) values (pg_temp.id(5, 1), 'X', 'monthly', 1)$$, '42501', null, 'no crea tarifas en A');
select throws_ok($$insert into class_templates (gym_id, class_type_id, weekday, start_time, duration_min, capacity)
  values (pg_temp.id(5, 2), pg_temp.id(3, 1), 1, '10:00', 60, 5)$$, '23503', null, 'no mezcla una actividad de A en su horario');
select throws_ok($$update class_sessions set coach_id = pg_temp.id(2, 1) where id = pg_temp.id(6, 2)$$, '23503', null, 'ni a un entrenador de A');
select throws_ok($$insert into wod_results (wod_id, profile_id, score) values (pg_temp.id(7, 1), pg_temp.id(2, 2), 1)$$, '42501', null, 'no puntúa en un WOD de A');
update gyms set name = 'Mío', kind = 'studio' where id = pg_temp.id(5, 1);
select lives_ok($$update gyms set kind = 'studio' where id = pg_temp.id(5, 2)$$, 'elige el tipo de su centro');
select throws_ok($$update gyms set kind = 'otro' where id = pg_temp.id(5, 2)$$, '23514', null, 'pero solo uno de los que hay');
select throws_ok($$update gyms set active = true where id = pg_temp.id(5, 2)$$, '42501', null, 'no decide si su gimnasio está abierto');
select is_empty($$select * from get_absences(pg_temp.id(5, 1))$$, 'ni quién deja de venir a A');
select is((select last_visit from get_attendance(pg_temp.id(2, 3))), null, 'ni cuándo vino un socio de A');
select throws_ok($$select set_followup(pg_temp.id(2, 3), 14)$$, 'not_allowed', 'ni apunta que lo ha contactado');
select throws_ok($$select create_gym('C', 'box-c', 'x@t.test')$$, 'not_allowed', 'no crea gimnasios');
select is_empty('select * from list_gyms()', 'no lista los demás');
select is((select array_agg(id) from workout_plans), array[pg_temp.id(7, 6)], 'solo ve sus propios plannings');
select throws_ok($$insert into workout_plans (profile_id, options, sessions) values (pg_temp.id(2, 3), '{}', '[]')$$, '42501', null, 'no guarda plannings a nombre de otra persona');

-- Los plannings son privados incluso para quien administra el mismo gimnasio --
select pg_temp.login(1);
select is_empty('select * from workout_plans', 'el box no ve los plannings de sus atletas');
select pg_temp.login(3);
select lives_ok($$insert into workout_plans (profile_id, options, sessions)
  select pg_temp.id(2, 3), '{}', '[]' from generate_series(1, 55)$$, 'cada atleta guarda los suyos');
select is((select count(*)::int from workout_plans), 50, 'y se conservan los 50 últimos');

select throws_ok($$insert into workout_plans (profile_id, options, sessions, saved) values (pg_temp.id(2, 3), '{}', '[]', true)$$, '42501', null, 'se guardan después de generarlos');
update workout_plans set saved = true where id = (select id from workout_plans order by created_at limit 1);
insert into workout_plans (profile_id, options, sessions) select pg_temp.id(2, 3), '{}', '[]' from generate_series(1, 60);
select results_eq('select saved, count(*)::int from workout_plans group by 1 order by 1', 'values (false, 50), (true, 1)', 'un planning guardado no se borra al generar otros');
select pg_temp.login(2);
update workout_plans set saved = false;
select pg_temp.login(3);
select is((select count(*)::int from workout_plans where saved), 1, 'ni lo cambia nadie más');
update workout_plans set saved = true;
insert into workout_plans (profile_id, options, sessions) select pg_temp.id(2, 3), '{}', '[]' from generate_series(1, 50);
select throws_ok('update workout_plans set saved = true', 'too_many_saved_plans', 'hasta 100 guardados');

-- Unirse a otro gimnasio con la misma cuenta ---------------------------------
select pg_temp.login(3);
select is(join_gym('no-existe'), null, 'código desconocido');
select throws_ok($$select join_gym('box-a')$$, 'already_member', 'ya está en ese gimnasio');
select lives_ok($$select join_gym(' BOX-B ')$$, 'pide entrar en B');
select is((select full_name || ' ' || status from profiles where gym_id = pg_temp.id(5, 2)), 'Persona 3 pending', 'queda pendiente de aceptar');
select is_empty($$select * from get_sessions(pg_temp.id(5, 2))$$, 'y mientras tanto no ve sus clases');

-- Plataforma -------------------------------------------------------------------
select pg_temp.login(4);
select is((select count(*)::int from list_gyms()), 2, 've los gimnasios');
select is((select name from list_gyms() where code = 'box-a'), 'A', 'el nombre de A sigue intacto');
select is_empty('select * from profiles', 'pero no los datos de sus socios');
-- El enlace solo lo devuelve la función; aquí se guarda para usarlo después.
create temp table link (gym text, token text);
insert into link values ('c', create_gym('C', 'box-c', 'Nueva@T.test')), ('d', create_gym('D', 'box-d', 'u3@t.test', 'studio')),
  ('e', create_gym('E', 'box-e', 'errata@t.test'));
select throws_ok($$select create_gym('F', 'box-f', 'x@t.test', 'otro')$$, '23514', null, 'el tipo de centro tiene que existir');
select revoke_gym_invite(id, 'Errata@t.test') from list_gyms() where code = 'box-e';
select is_empty($$select * from get_invite((select token from link where gym = 'e'))$$, 'una invitación retirada deja de servir');
select is((select gym_name || ' ' || email from get_invite((select token from link where gym = 'c'))), 'C nueva@t.test', 'el enlace dice a qué invita');

-- Con cuenta previa: hace falta el enlace, el mismo correo y haber entrado con contraseña.
create function pg_temp.login(n int, p_method text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', p_method)))::text, true);
$$;
select pg_temp.login(1, 'password');
select throws_ok($$select accept_invite((select token from link where gym = 'd'))$$, 'invite_other_email', 'el enlace no sirve con otro correo');
select throws_ok($$select revoke_gym_invite(pg_temp.id(5, 1), 'u3@t.test')$$, 'not_allowed', 'un gimnasio no toca las invitaciones');
select pg_temp.login(3, 'otp');
select throws_ok($$select accept_invite((select token from link where gym = 'd'))$$, 'password_needed', 'ni entrando sin contraseña');
select throws_ok($$select accept_invite('otro')$$, 'invite_not_found', 'ni con un enlace inventado');
select pg_temp.login(3, 'password');
select lives_ok($$select accept_invite((select token from link where gym = 'd'))$$, 'con todo en orden, acepta');
select is((select role::text || status from profiles where user_id = auth.uid()
  and gym_id = (select id from gyms where code = 'box-d')), 'adminactive', 'y administra el gimnasio');
select throws_ok($$select accept_invite((select token from link where gym = 'd'))$$, 'invite_not_found', 'el enlace es de un solo uso');

-- Cuenta nueva.
reset role;
insert into auth.users (id, email, email_confirmed_at) values (pg_temp.id(1, 6), 'nueva@t.test', now());
select is((select count(*)::int from profiles where user_id = pg_temp.id(1, 6)), 0, 'el correo sin el enlace no da nada');
delete from auth.users where id = pg_temp.id(1, 6);
insert into auth.users (id, email, raw_user_meta_data)
select pg_temp.id(1, 5), 'nueva@t.test', jsonb_build_object('invite', token) from link where gym = 'c';
select is((select count(*)::int from profiles where user_id = pg_temp.id(1, 5)), 0, 'sin confirmar el correo no administra nada');
update auth.users set email_confirmed_at = now() where id = pg_temp.id(1, 5);
select is((select role::text from profiles where user_id = pg_temp.id(1, 5)), 'admin', 'al confirmarlo, administra su gimnasio');

-- Una sesión cerrada en el servidor no da acceso aunque el token siga vigente.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, 1), 'role', 'authenticated',
  'session_id', gen_random_uuid())::text, true);
select is_empty('select * from plans', 'una sesión cerrada no ve nada del gimnasio');

-- Registro de administradores y datos de socios ---------------------------------
select pg_temp.login(3);
select results_eq($$select action from admin_log order by id$$, array['invited', 'admin_added'], 'el gimnasio ve quién lo administra desde la plataforma');
select pg_temp.login(2);
select is_empty('select * from admin_log', 'otro gimnasio no ve ese registro');
select is_empty($$select * from search_members(pg_temp.id(5, 1))$$, 'ni busca socios de A');
select is(count_members(pg_temp.id(5, 1)), null, 'ni cuántos tiene');
select is_empty($$select * from get_pending_tasks(pg_temp.id(5, 1))$$, 'ni ve lo pendiente de A');
select is_empty($$select * from list_coaches(pg_temp.id(5, 1))$$, 'ni su personal');
select is_empty($$select * from get_roster(pg_temp.id(6, 1))$$, 'ni sus listas de clase');
select pg_temp.login(1);
select is((select email || total from search_members(pg_temp.id(5, 1), p_search => 'ONA 3')), 'u3@t.test1', 'quien administra encuentra a sus socios');
select is((select total from search_members(pg_temp.id(5, 1), p_search => 'pérsona 3')), 1, 'con tilde de más');
reset role;
select is(private.plain('Tomás Núñez'), 'tomas nunez', 'o de menos');
set local role authenticated;
select is((select count(*)::int from get_pending_tasks(pg_temp.id(5, 1)) where kind = 'unpaid'), 1, 'y ve los cobros pendientes');
select is(count_members(pg_temp.id(5, 1)), 1, 'cuenta a sus socios, sin contarse');
select lives_ok($$select update_member(pg_temp.id(2, 3), 'coach', 'active')$$, 'nombra a una entrenadora');
select is(count_members(pg_temp.id(5, 1)), 0, 'que deja de contar como socia');
select pg_temp.login(3);
select is(count_members(pg_temp.id(5, 1)), null, 'y ella no ve el recuento');
select is((select count(*)::int from profiles where gym_id = pg_temp.id(5, 1)), 1, 'que solo lee su propia ficha');
select is((select string_agg(full_name || coalesce(email, '') || coalesce(phone, ''), ',') from search_members(pg_temp.id(5, 1))),
  'Persona 1,Persona 3', 'y de los demás solo ve el nombre');
select is((select full_name from get_roster(pg_temp.id(6, 1))), 'Persona 3', 'también al pasar lista');

-- Cuentas borradas: quedan los cobros sin nombre y el bloqueo -------------------
reset role;
update memberships set paid = true where id = pg_temp.id(8, 1);
update profiles set status = 'blocked' where id = pg_temp.id(2, 3);
delete from auth.users where id = pg_temp.id(1, 3);
set local role authenticated;
select pg_temp.login(1);
select results_eq('select plan_name, price_cents from past_payments', $$values ('Libre', 5000)$$, 'el gimnasio conserva el cobro');
select throws_ok('select * from gym_blocked_emails', '42501', null, 'las huellas de correos no se pueden leer');
select pg_temp.login(2);
select is_empty('select * from past_payments', 'otro gimnasio no ve esos cobros');
reset role;
insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.id(1, 7), 'U3@t.test', '{"gym_code":"box-a"}');
select is((select status::text from profiles where user_id = pg_temp.id(1, 7)), 'blocked', 'quien vuelve estando bloqueado sigue bloqueado');

set local role authenticated;
select pg_temp.login(4);
select set_gym_active(pg_temp.id(5, 1), false);
select throws_ok($$select delete_my_account()$$, 'last_platform_admin', 'la plataforma no se queda sin nadie');
select pg_temp.login(1);
select is_empty($$select * from get_sessions(pg_temp.id(5, 1))$$, 'un gimnasio cerrado no muestra clases');
select is_empty($$select * from plans$$, 'ni deja administrarlo');

-- Logo y color -----------------------------------------------------------------
select is_empty('select * from gym_logos where gym_id <> ' || quote_literal(pg_temp.id(5, 1)), 'un logo ajeno no se ve');
select throws_ok($$select set_gym_brand(pg_temp.id(5, 1), '#112233', null, false)$$, 'not_allowed', 'un gimnasio cerrado no cambia su logo');
select pg_temp.login(2);
select is_empty('select * from gym_logos', 'quien administra B no ve el logo de A');
select throws_ok($$select set_gym_brand(pg_temp.id(5, 1), '#112233', null, false)$$, 'not_allowed', 'ni lo cambia');
select throws_ok($$insert into gym_logos values (pg_temp.id(5, 2), pg_temp.logo(10, 10))$$, '42501', null, 'el logo no se escribe a mano');
select throws_ok($$update gyms set brand_color = '#112233'$$, '42501', null, 'ni el color');
select lives_ok($$select set_gym_brand(pg_temp.id(5, 2), '#1e88e5', pg_temp.logo(512, 100), true)$$, 'pone los suyos');
select results_eq('select brand_color, logo_dark, logo_at is not null from gyms', $$values ('#1E88E5', true, true)$$, 'y quedan guardados');
select throws_ok($$select set_gym_brand(pg_temp.id(5, 2), null, pg_temp.logo(513, 100), false)$$, 'invalid_logo', 'una imagen enorme no sirve');
select throws_ok($$select set_gym_brand(pg_temp.id(5, 2), null, 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', false)$$, 'invalid_logo', 'ni un SVG');
select throws_ok($$select set_gym_brand(pg_temp.id(5, 2), 'red', null, false)$$, '23514', null, 'ni un color que no lo es');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select results_eq($$select name, brand_color, logo_dark, logo is not null from gym_brand(' BOX-B ')$$,
  $$values ('B', '#1E88E5', true, true)$$, 'con el código se ve antes de tener cuenta');
select is_empty($$select * from gym_brand('box-a')$$, 'salvo si está cerrado');
reset role;
set local role authenticated;
select pg_temp.login(2);
select lives_ok($$select set_gym_brand(pg_temp.id(5, 2), null, null, true)$$, 'se pueden quitar');
select results_eq('select brand_color, logo_dark, logo_at, (select count(*)::int from gym_logos) from gyms',
  $$values (null::text, false, null::timestamptz, 0)$$, 'y vuelve a los de la app');

-- Fotos de perfil --------------------------------------------------------------
reset role;
create function pg_temp.photo(w int, h int) returns text language sql as $$
  select 'data:image/jpeg;base64,' || replace(encode(decode('ffd8' || 'ffe000044a46' || 'ffc0001108'
    || lpad(to_hex(h), 4, '0') || lpad(to_hex(w), 4, '0') || repeat('00', 30), 'hex'), 'base64'), E'\n', '');
$$;
create function pg_temp.photo_of(n int) returns uuid language sql security definer as $$ select photo from public.profiles where id = pg_temp.id(2, n); $$;
create function pg_temp.photos() returns int language sql security definer as $$ select count(*)::int from public.profile_photos; $$;
update gyms set active = true;
-- La persona 3 ya borró su cuenta: vuelve.
insert into auth.users (id, email, email_confirmed_at) values (pg_temp.id(1, 3), 'u3@t.test', now()) on conflict do nothing;
insert into profiles (id, user_id, gym_id, email, full_name, status) values (pg_temp.id(2, 3), pg_temp.id(1, 3), pg_temp.id(5, 1), 'u3@t.test', 'Persona 3', 'active');
insert into wod_results (wod_id, profile_id, score) values (pg_temp.id(7, 1), pg_temp.id(2, 3), 100);
set local role authenticated;
select pg_temp.login(3);
select throws_ok($$select set_photo(pg_temp.id(2, 3), 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')$$, 'invalid_photo', 'un SVG no sirve de foto');
select throws_ok($$select set_photo(pg_temp.id(2, 3), pg_temp.logo(100, 100))$$, 'invalid_photo', 'ni un PNG');
select throws_ok($$select set_photo(pg_temp.id(2, 3), pg_temp.photo(100, 513))$$, 'invalid_photo', 'ni una imagen enorme');
select throws_ok($$select set_photo(pg_temp.id(2, 3), 'data:image/jpeg;base64,/9j/' || repeat('A', 60))$$, 'invalid_photo', 'ni un JPEG que no dice cuánto mide');
select throws_ok($$select set_photo(pg_temp.id(2, 3), 'data:image/jpeg;base64,/9j/' || repeat('A', 61))$$, 'invalid_photo', 'ni uno mal cortado');
select lives_ok($$select set_photo(pg_temp.id(2, 3), pg_temp.photo(192, 192))$$, 'cada persona pone la suya');
select isnt(pg_temp.photo_of(3), null, 'y queda en su ficha');
select throws_ok($$select set_photo(pg_temp.id(2, 1), pg_temp.photo(192, 192))$$, 'not_allowed', 'pero no la de otra');
select throws_ok($$update profiles set photo = null$$, '42501', null, 'no se cambia a mano');
select throws_ok('select * from profile_photos', '42501', null, 'ni se leen todas de golpe');
select is((select image from get_photos(array[pg_temp.photo_of(3)])), pg_temp.photo(192, 192), 'se pide por su identificador');
select is((select photo from get_ranking(pg_temp.id(7, 1)) where is_me), pg_temp.photo_of(3), 'sale en el ranking');
select pg_temp.login(2);
select is_empty('select * from get_photos(array[pg_temp.photo_of(3)])', 'desde B no se ve una foto de A');
select throws_ok($$select set_photo(pg_temp.id(2, 3), null)$$, 'not_allowed', 'ni se quita');
select pg_temp.login(1);
select is((select photo from search_members(pg_temp.id(5, 1)) where id = pg_temp.id(2, 3)), pg_temp.photo_of(3), 'quien administra la ve en Socios');
select throws_ok($$select set_photo(pg_temp.id(2, 3), pg_temp.photo(10, 10))$$, 'not_allowed', 'no puede poner otra');
select lives_ok($$select set_photo(pg_temp.id(2, 3), null)$$, 'pero sí quitarla');
select is(pg_temp.photo_of(3), null, 'y la ficha se queda sin ella');
select pg_temp.login(3);
select set_photo(pg_temp.id(2, 3), pg_temp.photo(10, 10));
select set_photo(pg_temp.id(2, 3), pg_temp.photo(20, 20));
select is(pg_temp.photos(), 1, 'la anterior no se guarda');

-- Una por persona: la misma en todos sus centros. La 3 entra ahora también en B.
reset role;
insert into profiles (id, user_id, gym_id, email, full_name, status) values (pg_temp.id(2, 9), pg_temp.id(1, 3), pg_temp.id(5, 2), 'u3@t.test', 'Persona 3', 'active');
set local role authenticated;
select is(pg_temp.photo_of(9), pg_temp.photo_of(3), 'en un centro nuevo entra con su foto');
select pg_temp.login(2);
select is((select image from get_photos(array[pg_temp.photo_of(3)])), pg_temp.photo(20, 20), 'y allí también se ve');
select pg_temp.login(3);
select lives_ok($$select set_photo(pg_temp.id(2, 9), pg_temp.photo(30, 30))$$, 'la cambia desde cualquiera');
select is(pg_temp.photo_of(3), pg_temp.photo_of(9), 'y cambia en los dos');
select is((select image from get_photos(array[pg_temp.photo_of(3)])), pg_temp.photo(30, 30), 'por la nueva');
select is(pg_temp.photos(), 1, 'que se guarda una sola vez');
select is(pg_temp.photo_of(1), null, 'las demás personas siguen como estaban');
select pg_temp.login(2);
select lives_ok($$select set_photo(pg_temp.id(2, 9), null)$$, 'la administración de un centro la quita');
select is(coalesce(pg_temp.photo_of(3), pg_temp.photo_of(9)), null, 'de todos');
select is(pg_temp.photos(), 0, 'y deja de guardarse');
select pg_temp.login(3);
select set_photo(pg_temp.id(2, 3), pg_temp.photo(10, 10));
reset role;
delete from profiles where id = pg_temp.id(2, 9);
set local role authenticated;
select is(pg_temp.photos(), 1, 'dejar un centro no la borra');
reset role;
delete from profiles where id = pg_temp.id(2, 3);
insert into profiles (id, user_id, gym_id, email, full_name, status) values (pg_temp.id(2, 3), pg_temp.id(1, 3), pg_temp.id(5, 1), 'u3@t.test', 'Persona 3', 'active');
set local role authenticated;
select isnt(pg_temp.photo_of(3), null, 'y al volver la recupera');
reset role;
delete from auth.users where id = pg_temp.id(1, 3);
set local role authenticated;
select is(pg_temp.photos(), 0, 'se borra con la cuenta');

-- Adivinar códigos -------------------------------------------------------------
select pg_temp.login(2);
select count(join_gym('x' || n)) from generate_series(1, 20) n;
select throws_ok($$select join_gym('box-b')$$, 'too_many_attempts', 'tras 20 fallos hay que esperar');

select * from finish();
rollback;
