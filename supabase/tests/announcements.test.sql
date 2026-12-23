begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(22);

-- 1 y 2 administran A, 3 administra B, 10 y 11 son atletas de A, 12 está bloqueado y 13 es de B.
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
select pg_temp.person(1, 'admin'), pg_temp.person(2, 'admin'), pg_temp.person(3, 'admin', 2), pg_temp.person(10), pg_temp.person(11),
  pg_temp.person(12, p_status => 'blocked'), pg_temp.person(13, p_gym => 2);
insert into private.push_devices (token, user_id) select 'ExpoPushToken[' || n || ']', pg_temp.id(1, n) from unnest(array[1, 2, 3, 10, 11, 12, 13]) n;
update profiles set notifications_off = '{news}' where id = pg_temp.id(2, 11);

set local role authenticated;
select pg_temp.login(10);
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Hola', '', pg_temp.today())$$, 'not_allowed', 'un socio no publica');
select throws_ok($$insert into announcements (gym_id, title, visible_until) values (pg_temp.id(5, 1), 'Hola', pg_temp.today())$$, '42501', null, 'ni escribiendo a mano');
select pg_temp.login(3);
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Hola', '', pg_temp.today())$$, 'not_allowed', 'ni quien administra otro gimnasio');

select pg_temp.login(1);
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Hola', '', pg_temp.today() - 1)$$, 'invalid_until', 'no en el pasado');
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Hola', '', pg_temp.today() + 61)$$, 'invalid_until', 'ni para siempre');
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Hola', '', null)$$, 'invalid_until', 'ni sin fecha');
select throws_ok($$select post_announcement(pg_temp.id(5, 1), '  ', '', pg_temp.today())$$, '23514', null, 'hace falta un título');
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Hola', repeat('x', 1001), pg_temp.today())$$, '23514', null, 'y un texto razonable');
select lives_ok($$select post_announcement(pg_temp.id(5, 1), ' Cerramos el viernes ', ' Es festivo. ', pg_temp.today() + 7)$$, 'quien administra publica');
select results_eq('select title, body from announcements', $$values ('Cerramos el viernes', 'Es festivo.')$$, 'sin espacios de más');

reset role;
select results_eq($$select token collate "C" from private.push_queue order by 1$$, array['ExpoPushToken[10]' collate "C", 'ExpoPushToken[2]'],
  'llega a los activos del gimnasio que no lo han apagado, y no a quien lo escribe');
select results_eq('select distinct title, body, url from private.push_queue', $$values ('Cerramos el viernes', 'Es festivo.', '/')$$, 'con su texto');
set local role authenticated;
select pg_temp.login(1);
select post_announcement(pg_temp.id(5, 1), 'Hoy hay fiesta', '', pg_temp.today());
reset role;
select is((select distinct body from private.push_queue where title = 'Hoy hay fiesta'), 'Box A', 'sin texto, dice de qué box es');
select ok((select bool_and(expires_at <= (pg_temp.today() + 1)::timestamp at time zone 'Europe/Madrid') from private.push_queue where title = 'Hoy hay fiesta'),
  'y no llega al día siguiente');

set local role authenticated;
select pg_temp.login(10);
select is((select count(*)::int from announcements), 2, 'los socios los ven');
select throws_ok($$select remove_announcement((select id from announcements limit 1))$$, 'not_allowed', 'pero no los borran');
create temp table one as select id from announcements where title = 'Hoy hay fiesta';
select pg_temp.login(13);
select is_empty('select * from announcements', 'otro gimnasio no ve nada');
select pg_temp.login(3);
select throws_ok('select remove_announcement(id) from one', 'not_allowed', 'ni quien lo administra borra los de A');

select pg_temp.login(2);
select lives_ok('select remove_announcement(id) from one', 'quien administra lo retira');
select is((select count(*)::int from announcements), 1, 'y deja de verse');
select count(post_announcement(pg_temp.id(5, 1), 'Otro ' || n, '', pg_temp.today())) from generate_series(1, 3) n;
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Demasiados', '', pg_temp.today())$$, 'too_many_announcements', 'cinco al día, contando los borrados');
select pg_temp.login(3);
select lives_ok($$select post_announcement(pg_temp.id(5, 2), 'En B', '', pg_temp.today())$$, 'y cada gimnasio con su cuenta');

select * from finish();
rollback;
