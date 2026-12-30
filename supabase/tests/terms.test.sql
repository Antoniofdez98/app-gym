begin;
-- Solo aquí: las funciones de apoyo de la prueba las usa también `authenticated`.
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

-- 1 administra A y 2 es atleta.
truncate public.gyms, public.platform_admins cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'Box A', 'box-a');
insert into auth.users (id, email, email_confirmed_at) select pg_temp.id(1, n), 'u' || n || '@t.test', now() from generate_series(1, 2) n;
insert into profiles (id, user_id, gym_id, email, full_name, role, status) values
  (pg_temp.id(2, 1), pg_temp.id(1, 1), pg_temp.id(5, 1), 'u1@t.test', 'Persona 1', 'admin', 'active'),
  (pg_temp.id(2, 2), pg_temp.id(1, 2), pg_temp.id(5, 1), 'u2@t.test', 'Persona 2', 'athlete', 'active');

-- Normas ------------------------------------------------------------------------
set local role authenticated;
select pg_temp.login(2);
select is(terms_accepted(), false, 'al principio no las ha aceptado');
select throws_ok('select * from terms_acceptances', '42501', null, 'no se lee a mano');
select throws_ok($$insert into terms_acceptances values (auth.uid(), '2099-01-01')$$, '42501', null, 'ni se escribe');
select lives_ok('select accept_terms()', 'las acepta');
select lives_ok('select accept_terms()', 'y repetirlo no falla');
select is(terms_accepted(), true, 'y ya no se le piden');
select pg_temp.login(1);
select is(terms_accepted(), false, 'cada persona, las suyas');
reset role;
update terms_acceptances set version = '2020-01-01', accepted_at = '2020-01-01';
set local role authenticated;
select pg_temp.login(2);
select is(terms_accepted(), false, 'con un texto nuevo se vuelven a pedir');
select accept_terms();
reset role;
select is((select accepted_at from terms_acceptances), now(), 'y queda cuándo aceptó el último');
set local role anon;
select throws_ok('select accept_terms()', '42501', null, 'sin cuenta no se aceptan');

-- Filtro ------------------------------------------------------------------------
select is(is_name_allowed('Ana PUTÓN'), false, 'un insulto no sirve de nombre, con tildes o mayúsculas');
select is(is_name_allowed('Puta.Madre'), false, 'ni pegado con signos');
select is(is_name_allowed(U&'Maric\006F\0301n'), false, 'ni con la tilde escrita aparte');
select is(is_name_allowed(n), true, n || ' sí')
from unnest(array['María Polla', 'Computadora Pérez', 'Íñigo Cabrón', 'Reputación', 'Nasty Girls', 'Saltos al cono', 'Año nuevo', '']) n;
reset role;
set local role authenticated;
select pg_temp.login(2);
select throws_ok($$update profiles set full_name = 'Gilipollas' where id = pg_temp.id(2, 2)$$, 'offensive_text', 'un socio no se cambia el nombre por un insulto');
select lives_ok($$update profiles set full_name = 'Ana Gil' where id = pg_temp.id(2, 2)$$, 'por otro nombre, sí');
select pg_temp.login(1);
select throws_ok($$select post_announcement(pg_temp.id(5, 1), 'Hola', 'Sois unos gilipollas', (now() at time zone 'Europe/Madrid')::date)$$,
  'offensive_text', 'ni un aviso');
select throws_ok($$insert into wods (gym_id, day, title, description, score_type) values (pg_temp.id(5, 1), current_date, 'La puta', '', 'none')$$,
  'offensive_text', 'ni un entrenamiento');
select throws_ok($$insert into class_types (gym_id, name, color) values (pg_temp.id(5, 1), 'Porno', '#112233')$$, 'offensive_text', 'ni una actividad');
select throws_ok($$update gyms set name = 'Box Nazi' where id = pg_temp.id(5, 1)$$, 'offensive_text', 'ni el centro');
select throws_ok('select * from private.banned_words', '42501', null, 'la lista no se lee');
reset role;
alter table profiles disable trigger profiles_offensive;
update profiles set full_name = 'Puta' where id = pg_temp.id(2, 2);
alter table profiles enable trigger profiles_offensive;
select lives_ok($$update profiles set full_name = full_name, phone = '600' where id = pg_temp.id(2, 2)$$, 'lo que ya estaba no impide cambiar lo demás');

select * from finish();
rollback;
