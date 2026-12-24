-- Solicitudes desde la página para boxes.
begin;
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);

-- 1 lleva la plataforma y 2 administra un gimnasio.
truncate public.gyms, public.platform_admins, public.contact_requests cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;
insert into auth.users (id, email, email_confirmed_at)
select pg_temp.id(1, n), 'u' || n || '@t.test', now() from generate_series(1, 2) n;
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'A', 'box-a');
insert into profiles (user_id, gym_id, email, full_name, role, status)
values (pg_temp.id(1, 2), pg_temp.id(5, 1), 'u2@t.test', 'Admin', 'admin', 'active');
insert into platform_admins values (pg_temp.id(1, 1));

set local role anon;
select set_config('request.headers', '{"x-forwarded-for": "203.0.113.7"}', true);
select lives_ok($$select request_contact(' Eva ', 'Box Norte', ' EVA@Box.test ', '', 'De 50 a 150', null, 'Gimnasio')$$, 'se escribe sin cuenta');
select throws_ok($$select request_contact('Eva', '  ', 'eva@box.test')$$, '23514', null, 'hace falta el nombre del box');
select throws_ok($$select request_contact('Eva', 'Box', 'eva')$$, '23514', null, 'y un correo que lo parezca');
select throws_ok($$select request_contact('Eva', 'Box', 'e@b.test', null, null, repeat('x', 1001))$$, '23514', null, 'el mensaje tiene un máximo');
select throws_ok('select * from contact_requests', '42501', null, 'sin cuenta no se leen');
select request_contact('Eva', 'Box', 'e' || n || '@box.test') from generate_series(1, 4) n;
select throws_ok($$select request_contact('Eva', 'Box', 'e5@box.test')$$, 'too_many_requests', 'cinco por hora desde la misma dirección');
select set_config('request.headers', '{"x-forwarded-for": "203.0.113.8"}', true);
select lives_ok($$select request_contact('Leo', 'Box', 'leo@box.test')$$, 'otra dirección sí puede');

set local role authenticated;
select pg_temp.login(2);
select is_empty('select * from contact_requests', 'quien administra un gimnasio no las ve');
select pg_temp.login(1);
select results_eq($$select name, email, phone, members, kind from contact_requests where gym_name = 'Box Norte'$$,
  $$values ('Eva', 'eva@box.test', null::text, 'De 50 a 150', 'Gimnasio')$$, 'la plataforma las ve, limpias');
select lives_ok('update contact_requests set answered_at = now()', 'y las marca como respondidas');
select throws_ok($$update contact_requests set email = 'x@x.test'$$, '42501', null, 'sin cambiar lo que pone');
select throws_ok($$insert into contact_requests (name, gym_name, email) values ('a', 'b', 'c@d.test')$$, '42501', null, 'ni inventarlas');
delete from contact_requests;
select is_empty('select * from contact_requests', 'también las borra');

select * from finish();
rollback;
