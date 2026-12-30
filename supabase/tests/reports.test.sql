begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

-- 1 y 2 administran A, 3 administra B, 4 lleva la plataforma y es atleta de B, 10 y 11 son atletas de A, 12 está bloqueado y 13 es de B.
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
select pg_temp.person(1, 'admin'), pg_temp.person(2, 'admin'), pg_temp.person(3, 'admin', 2), pg_temp.person(4, p_gym => 2), pg_temp.person(10), pg_temp.person(11),
  pg_temp.person(12, p_status => 'blocked'), pg_temp.person(13, p_gym => 2);
insert into private.push_devices (token, user_id) select 'ExpoPushToken[' || n || ']', pg_temp.id(1, n) from unnest(array[1, 2, 3, 4, 10, 11, 12, 13]) n;
insert into platform_admins values (pg_temp.id(1, 4));
insert into announcements (id, gym_id, title, body, visible_until) values
  (pg_temp.id(6, 1), pg_temp.id(5, 1), 'Cerramos', 'Es festivo', pg_temp.today()), (pg_temp.id(6, 2), pg_temp.id(5, 2), 'Otro', '', pg_temp.today());
insert into wods (id, gym_id, day, title, description, score_type, published) values
  (pg_temp.id(7, 1), pg_temp.id(5, 1), pg_temp.today(), 'Fran', '21-15-9', 'time', true),
  (pg_temp.id(7, 2), pg_temp.id(5, 1), pg_temp.today(), 'Borrador', '', 'time', false);
insert into wod_results (wod_id, profile_id, score) values (pg_temp.id(7, 1), pg_temp.id(2, 11), 100);
create function pg_temp.pushed(p_url text) returns text language sql security definer as $$
  select string_agg(substring(token from '\d+'), ',' order by substring(token from '\d+')::int) from private.push_queue where url = p_url;
$$;
create function pg_temp.report(p_target uuid, p_kind text default 'person', p_details text default '') returns void language sql as $$
  select report_content(pg_temp.id(5, 1), p_kind, p_target, 'offensive', p_details);
$$;

set local role authenticated;
select pg_temp.login(10);
select is((select profile_id from get_ranking(pg_temp.id(7, 1))), pg_temp.id(2, 11), 'el ranking dice de quién es cada fila');
select throws_ok($$select * from content_reports$$, '42501', null, 'las denuncias no se leen a mano');
select throws_ok($$insert into content_reports (gym_id, kind, content, reason) values (pg_temp.id(5, 1), 'centre', 'x', 'other')$$, '42501', null, 'ni se escriben');
select throws_ok($$select pg_temp.report(pg_temp.id(2, 10))$$, 'nothing_to_report', 'nadie se denuncia a sí mismo');
select throws_ok($$select pg_temp.report(pg_temp.id(2, 13))$$, 'nothing_to_report', 'ni a alguien de otro centro');
select throws_ok($$select pg_temp.report(pg_temp.id(2, 12))$$, 'nothing_to_report', 'ni a quien ya está bloqueado');
select throws_ok($$select pg_temp.report(pg_temp.id(6, 2), 'announcement')$$, 'nothing_to_report', 'ni un aviso de otro centro');
select throws_ok($$select pg_temp.report(pg_temp.id(7, 2), 'workout')$$, 'nothing_to_report', 'ni un entrenamiento sin publicar');
select throws_ok($$select pg_temp.report(null, 'centre', '  ')$$, 'nothing_to_report', 'del centro hay que decir qué');
select throws_ok($$select pg_temp.report(null, 'nada')$$, 'nothing_to_report', 'ni lo que no existe');
select throws_ok($$select report_content(pg_temp.id(5, 2), 'person', pg_temp.id(2, 13), 'offensive')$$, 'not_allowed', 'ni en un centro que no es el suyo');
select throws_ok($$select report_content(pg_temp.id(5, 1), 'person', pg_temp.id(2, 11), 'porque sí')$$, '23514', null, 'el motivo es de la lista');
select lives_ok($$select pg_temp.report(pg_temp.id(2, 11), p_details => ' Mira su foto ')$$, 'un socio denuncia a otro');
select throws_ok($$select pg_temp.report(pg_temp.id(2, 11))$$, 'already_reported', 'una vez');
select is(pg_temp.pushed('/manage/reports'), '1,2', 'avisa a la administración de su centro');
select is(pg_temp.pushed('/platform'), null, 'y a nadie más');
select is_empty($$select * from get_reports(pg_temp.id(5, 1))$$, 'un socio no ve las denuncias');
select is_empty('select * from get_platform_reports()', 'ni las de la plataforma');
select pg_temp.login(12);
select throws_ok($$select pg_temp.report(pg_temp.id(2, 11))$$, 'not_allowed', 'quien está bloqueado no denuncia');

select pg_temp.login(3);
select is_empty($$select * from get_reports(pg_temp.id(5, 1))$$, 'quien administra otro centro no las ve');
select pg_temp.login(4);
select is_empty($$select * from get_reports(pg_temp.id(5, 1))$$, 'ni quien lleva la plataforma');
select is_empty('select * from get_platform_reports()', 'que tampoco las recibe por su lado');
select pg_temp.login(1);
select results_eq($$select profile_id, full_name, content, changed, reason, details from get_reports(pg_temp.id(5, 1))$$,
  $$values (pg_temp.id(2, 11), 'Socio 11', 'Socio 11', false, 'offensive', 'Mira su foto')$$, 'quien administra ve qué y por qué');
reset role;
create function pg_temp.report_of(p_profile int) returns uuid language sql security definer as $$
  select id from public.content_reports where profile_id = pg_temp.id(2, p_profile) and resolved_at is null;
$$;
update profiles set full_name = 'Otro nombre' where id = pg_temp.id(2, 11);
set local role authenticated;
select results_eq($$select content, changed from get_reports(pg_temp.id(5, 1))$$, $$values ('Socio 11', true)$$, 'si lo cambia, queda lo que había');
select pg_temp.login(10);
select throws_ok($$select resolve_report(pg_temp.report_of(11))$$, 'not_allowed', 'un socio no la da por revisada');
select pg_temp.login(3);
select throws_ok($$select resolve_report(pg_temp.report_of(11))$$, 'not_allowed', 'ni otro centro');
select pg_temp.login(4);
select throws_ok($$select resolve_report(pg_temp.report_of(11))$$, 'not_allowed', 'ni la plataforma, si es del centro');
select pg_temp.login(1);
select lives_ok($$select resolve_report(pg_temp.report_of(11))$$, 'quien administra, sí');
select is_empty($$select * from get_reports(pg_temp.id(5, 1))$$, 'y deja de salir');

-- Lo del centro y de quien lo administra -----------------------------------------
select pg_temp.login(10);
select lives_ok($$select pg_temp.report(pg_temp.id(2, 11))$$, 'ya revisada, se puede volver a denunciar');
select pg_temp.report(pg_temp.id(2, 1));
select pg_temp.report(pg_temp.id(6, 1), 'announcement');
select pg_temp.report(pg_temp.id(7, 1), 'workout');
select pg_temp.report(null, 'centre', 'El logo');
select is(pg_temp.pushed('/platform'), '4,4,4,4', 'avisa a quien lleva la plataforma');
select pg_temp.login(1);
select results_eq($$select profile_id from get_reports(pg_temp.id(5, 1))$$, $$values (pg_temp.id(2, 11))$$, 'el centro no ve lo que le denuncian a él');
select throws_ok($$select resolve_report(pg_temp.report_of(1))$$, 'not_allowed', 'ni lo da por revisado');
select is_empty('select * from get_platform_reports()', 'ni lee las de la plataforma');
select pg_temp.login(4);
select bag_eq('select gym_name, kind, content, details from get_platform_reports()', $$values
  ('Box A', 'person', 'Socio 1', ''), ('Box A', 'announcement', E'Cerramos\nEs festivo', ''),
  ('Box A', 'workout', E'Fran\n21-15-9', ''), ('Box A', 'centre', 'Box A', 'El logo')$$, 'lo revisa la plataforma');
select lives_ok($$select resolve_report(pg_temp.report_of(1))$$, 'y lo da por revisado');
select is((select count(*)::int from get_platform_reports()), 3, 'y deja de salir');
reset role;
update profiles set role = 'admin' where id = pg_temp.id(2, 11);
set local role authenticated;
select is((select count(*)::int from get_platform_reports()), 4, 'si pasa a administrar, su denuncia pasa a la plataforma');

-- Límite y borrado ---------------------------------------------------------------
select pg_temp.login(10);
select pg_temp.report(null, 'centre', 'Otra') from generate_series(1, 4);
select throws_ok($$select pg_temp.report(null, 'centre', 'Otra')$$, 'too_many_reports', 'diez al día como mucho');
reset role;
delete from profiles where id = pg_temp.id(2, 10);
select is((select count(*)::int from content_reports), 10, 'si quien denuncia borra su cuenta, siguen en pie');
delete from profiles where id = pg_temp.id(2, 11);
select is((select count(*)::int from content_reports), 8, 'y las de quien borra la suya desaparecen');

select * from finish();
rollback;
