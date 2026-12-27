-- El contrato de datos: apagado no cambia nada; activo, hace falta para añadir socios.
begin;
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(47);

-- Administran 1 (A) y 2 (B); 3 entrena en A; 5 espera el alta en A; 4 lleva la plataforma.
truncate public.gyms, public.platform_admins, public.data_contracts cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated')::text, true);
$$;
-- El último texto guardado, sin pasar por los permisos.
create function pg_temp.latest() returns uuid language sql security definer as $$
  select id from public.data_contracts order by published_at desc nulls first limit 1;
$$;
create function pg_temp.accept(p_gym int, p_contract uuid default pg_temp.latest(), p_nif text default ' b-1234567.4 ') returns void language sql as $$
  select public.accept_contract(pg_temp.id(5, p_gym), p_contract, ' Centro SL ', p_nif, 'Calle Mayor 1, Granada', 'Ana Prueba', '12345678z', 'Administradora', 'Datos@t.test');
$$;
insert into auth.users (id, email, email_confirmed_at) select pg_temp.id(1, n), 'u' || n || '@t.test', now() from generate_series(1, 5) n;
insert into platform_admins values (pg_temp.id(1, 4));
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'A', 'box-a'), (pg_temp.id(5, 2), 'B', 'box-b');
insert into profiles (id, user_id, gym_id, email, full_name, role, status)
select pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, case n when 2 then 2 else 1 end), 'u' || n || '@t.test', 'Persona ' || n,
  (case n when 3 then 'coach' when 5 then 'athlete' else 'admin' end)::member_role, (case n when 5 then 'pending' else 'active' end)::member_status
from unnest(array[1, 2, 3, 5]) n;

set local role authenticated;

-- Apagado -----------------------------------------------------------------------
select pg_temp.login(4);
select lives_ok($$select save_contract_draft('Primer texto con [[NIF]]')$$, 'la plataforma guarda un borrador');
select lives_ok($$select save_contract_draft('Texto uno [[NIF]]')$$, 'y lo cambia');
select is((select count(*)::int from data_contracts), 1, 'sin crear otro');
select pg_temp.login(1);
select is_empty('select * from contract_to_accept(pg_temp.id(5, 1))', 'con un borrador no se pide nada');
select is_empty('select * from data_contracts', 'ni se ve el texto');
select lives_ok($$select invite_member(pg_temp.id(5, 1), 'antes@t.test')$$, 'y se invita como siempre');
select throws_ok('select pg_temp.accept(1)', 'contract_changed', 'un borrador no se puede aceptar');

-- Solo la plataforma lo lleva ------------------------------------------------------
select throws_ok($$select save_contract_draft('x')$$, 'not_allowed', 'quien administra un centro no cambia el texto');
select throws_ok('select activate_contract(pg_temp.latest())', 'not_allowed', 'ni lo activa');
select throws_ok('select deactivate_contract()', 'not_allowed', 'ni lo apaga');
select throws_ok('select set_contract_waiver(pg_temp.id(5, 1), true)', 'not_allowed', 'ni se libra de él');
select is_empty('select * from waived_gyms()', 'ni ve quién se libra');
select throws_ok($$insert into data_contracts (body) values ('x')$$, '42501', null, 'tampoco a mano');

select pg_temp.login(4);
select throws_ok('select activate_contract(pg_temp.latest())', 'contract_unfinished', 'con huecos sin rellenar no se activa');
select save_contract_draft('Texto uno');
select lives_ok('select activate_contract(pg_temp.latest())', 'completo, sí');
create temp table texts as select 1 as n, pg_temp.latest() as id;

-- Activo -------------------------------------------------------------------------
select pg_temp.login(1);
select results_eq('select contract_id, required from contract_to_accept(pg_temp.id(5, 1))', 'select id, true from texts', 'se le pide');
select is((select body from data_contracts), 'Texto uno', 'y puede leerlo');
select throws_ok($$select invite_member(pg_temp.id(5, 1), 'x@t.test')$$, 'contract_needed', 'sin aceptarlo no se invita');
select throws_ok($$select import_members(pg_temp.id(5, 1), '[{"email": "y@t.test", "full_name": "Y"}]')$$, 'contract_needed', 'ni se importa');
select throws_ok($$select update_member(pg_temp.id(2, 5), 'athlete', 'active')$$, 'contract_needed', 'ni se acepta un alta');
select lives_ok($$select update_member(pg_temp.id(2, 3), 'athlete', 'active')$$, 'a quien ya estaba se le sigue llevando');
select lives_ok($$select update_member(pg_temp.id(2, 3), 'coach', 'active')$$, 'con cualquier papel');
select is_empty('select * from contract_to_accept(pg_temp.id(5, 2))', 'no ve lo que le toca a otro centro');
select throws_ok('select pg_temp.accept(2)', 'not_allowed', 'ni acepta por él');
select pg_temp.login(3);
select is_empty('select * from contract_to_accept(pg_temp.id(5, 1))', 'a quien entrena no se le pide');
select is_empty('select * from data_contracts', 'ni lo lee');
select throws_ok('select pg_temp.accept(1)', 'not_allowed', 'ni lo acepta');
select pg_temp.login(1);
select throws_ok($$select pg_temp.accept(1, p_nif => '1234')$$, '23514', null, 'el NIF tiene que serlo');
select lives_ok('select pg_temp.accept(1)', 'quien administra lo acepta');
select results_eq('select company, tax_id, signer_id, contact_email, account_email, accepted_by from contract_acceptances',
  $$values ('Centro SL', 'B12345674', '12345678Z', 'datos@t.test', 'u1@t.test', pg_temp.id(1, 1))$$, 'y queda quién y con qué cuenta');
select lives_ok('select pg_temp.accept(1)', 'repetirlo no da error');
select is((select count(*)::int from contract_acceptances), 1, 'ni lo duplica');
select throws_ok($$update contract_acceptances set company = 'Otra'$$, '42501', null, 'no se puede cambiar');
select throws_ok('delete from contract_acceptances', '42501', null, 'ni borrar');
select is_empty('select * from contract_to_accept(pg_temp.id(5, 1))', 'ya no se le pide');
select lives_ok($$select update_member(pg_temp.id(2, 5), 'athlete', 'active')$$, 'y ya puede aceptar altas');

-- Otro centro, y firmarlo aparte -----------------------------------------------------
select pg_temp.login(2);
select is_empty('select * from contract_acceptances', 'B no ve lo que firmó A');
select throws_ok($$select invite_member(pg_temp.id(5, 2), 'x@t.test')$$, 'contract_needed', 'ni le sirve');
select pg_temp.login(4);
select set_contract_waiver(pg_temp.id(5, 2), true);
select results_eq('select * from waived_gyms()', 'select pg_temp.id(5, 2)', 'la plataforma apunta que B lo tiene firmado aparte');
select pg_temp.login(2);
select lives_ok($$select invite_member(pg_temp.id(5, 2), 'x@t.test')$$, 'y B invita');
select is_empty('select * from data_contracts', 'sin que se le enseñe');

-- Un texto nuevo -------------------------------------------------------------------
select pg_temp.login(4);
select save_contract_draft('Texto dos');
select is((select body from data_contracts where active), 'Texto uno', 'el borrador nuevo no toca lo que se aceptó');
select activate_contract((select id from data_contracts where published_at is null));
select pg_temp.login(1);
select results_eq('select required from contract_to_accept(pg_temp.id(5, 1))', 'values (false)', 'a quien aceptó el anterior se le enseña sin pararle');
select throws_ok('select pg_temp.accept(1, (select id from texts))', 'contract_changed', 'no se acepta un texto que ya no vale');
select is((select count(*)::int from data_contracts), 2, 'puede leer el que aceptó y el nuevo');

-- Apagarlo, y borrar la cuenta de quien firmó --------------------------------------------
select pg_temp.login(4);
select deactivate_contract();
select pg_temp.login(1);
select is_empty('select * from contract_to_accept(pg_temp.id(5, 1))', 'apagado, deja de pedirse');
reset role;
delete from auth.users where id = pg_temp.id(1, 1);
select results_eq('select account_email, accepted_by from contract_acceptances', $$values ('u1@t.test', null::uuid)$$, 'sin la cuenta de quien firmó, la prueba se queda');

select * from finish();
rollback;
