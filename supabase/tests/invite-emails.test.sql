-- La invitación por correo, y aceptarla sin el enlace.
begin;
alter default privileges grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(29);

-- Administran 1 (box A) y 2 (box B); 3 entrena en A; 4 a 6 solo tienen cuenta; 7 lleva la plataforma.
truncate public.gyms, public.platform_admins cascade;
delete from auth.users;
create function pg_temp.id(p int, n int) returns uuid language sql as $$
  select (p || '0000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.login(n int, p_method text default 'password') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(1, n), 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', p_method)))::text, true);
$$;
create function pg_temp.person(n int, p_gym int default 1) returns text language sql security definer as $$
  select role || ' ' || status from public.profiles where user_id = pg_temp.id(1, n) and gym_id = pg_temp.id(5, p_gym);
$$;
insert into auth.users (id, email, email_confirmed_at)
select pg_temp.id(1, n), 'u' || n || '@t.test', now() from generate_series(1, 7) n;
insert into gyms (id, name, code) values (pg_temp.id(5, 1), 'A', 'box-a'), (pg_temp.id(5, 2), 'B', 'box-b');
insert into profiles (id, user_id, gym_id, email, full_name, role, status)
select pg_temp.id(2, n), pg_temp.id(1, n), pg_temp.id(5, case n when 2 then 2 else 1 end), 'u' || n || '@t.test', 'Persona ' || n,
  (array['admin', 'admin', 'coach'])[n]::member_role, 'active'
from generate_series(1, 3) n;
insert into platform_admins values (pg_temp.id(1, 7));
create temp table link (who text primary key, token text);
grant all on link to authenticated;

-- Quién puede mandarla.
set local role authenticated;
select pg_temp.login(1);
insert into link values ('u4', invite_member(pg_temp.id(5, 1), 'u4@t.test'));
select pg_temp.login(7);
insert into link values ('u5', add_gym_admin(pg_temp.id(5, 1), 'u5@t.test'));
select throws_ok($$select invite_email((select token from link where who = 'u4'))$$, 'not_allowed', 'la plataforma no manda las de un centro');
select pg_temp.login(2);
select throws_ok($$select invite_email((select token from link where who = 'u4'))$$, 'not_allowed', 'ni otro centro');
select pg_temp.login(3);
select throws_ok($$select invite_email((select token from link where who = 'u4'))$$, 'not_allowed', 'ni quien entrena');
select pg_temp.login(4);
select throws_ok($$select invite_email((select token from link where who = 'u4'))$$, 'not_allowed', 'ni quien la recibe');
select pg_temp.login(1);
select throws_ok($$select invite_email((select token from link where who = 'u5'))$$, 'not_allowed', 'ni el centro las de la plataforma');
select throws_ok($$select invite_email('nada')$$, 'invite_not_found', 'tiene que existir');
select is(invite_email((select token from link where who = 'u4')), '{"to":"u4@t.test","gym":"A","admin":false}', 'la administración, las suyas');
select throws_ok($$select invite_email((select token from link where who = 'u4'))$$, 'email_already_sent', 'una sola vez cada enlace');
select pg_temp.login(7);
select is(invite_email((select token from link where who = 'u5')), '{"to":"u5@t.test","gym":"A","admin":true}', 'y la plataforma, las suyas');
select throws_ok('select * from private.invite_emails', '42501', null, 'lo enviado no lo lee la app');

-- Los topes.
select pg_temp.login(1);
create function pg_temp.send(p_gym int, p_email text) returns jsonb language sql as $$
  select invite_email(invite_member(pg_temp.id(5, p_gym), p_email));
$$;
select pg_temp.send(1, 'u4@t.test') from generate_series(1, 2);
select throws_ok($$select pg_temp.send(1, 'U4@t.test')$$, 'email_too_many', 'tres al día a la misma persona');
select pg_temp.send(1, 'm' || n || '@t.test') from generate_series(1, 22) n;
select throws_ok($$select pg_temp.send(1, 'otra@t.test')$$, 'email_limit', '25 al día cada centro');
select lives_ok($$select invite_member(pg_temp.id(5, 1), 'otra@t.test')$$, 'que puede seguir invitando con el enlace');
select pg_temp.login(2);
select pg_temp.send(2, 'n' || n || '@t.test') from generate_series(1, 15) n;
select throws_ok($$select pg_temp.send(2, 'otra@t.test')$$, 'email_limit', 'y 40 entre todos');
select pg_temp.login(7);
select lives_ok($$select invite_email(add_gym_admin(pg_temp.id(5, 2), 'nuevo@t.test'))$$, 'el tope no para las de la plataforma');
reset role;
update private.invite_emails set created_at = now() - interval '25 hours';
set local role authenticated;
select pg_temp.login(2);
select lives_ok($$select pg_temp.send(2, 'otra@t.test')$$, 'al día siguiente se puede otra vez');

-- Aceptar sin el enlace.
select pg_temp.login(5);
select is_empty('select * from my_invites()', 'con el correo confirmado no basta para verla');
select throws_ok($$select accept_my_invite(pg_temp.id(5, 1))$$, 'invite_not_found', 'ni para aceptarla');
select pg_temp.login(5, 'otp');
select claim_email();
select results_eq('select gym_name, role::text from my_invites()', $$values ('A', 'admin')$$, 'quien demuestra que el correo es suyo la ve');
select throws_ok($$select accept_my_invite(pg_temp.id(5, 1))$$, 'password_needed', 'para administrar hace falta la contraseña');
select pg_temp.login(5);
select throws_ok($$select accept_my_invite(pg_temp.id(5, 2))$$, 'invite_not_found', 'la de otro centro no existe');
select is(accept_my_invite(pg_temp.id(5, 1)), pg_temp.id(5, 1), 'con ella, acepta');
select is(pg_temp.person(5), 'admin active', 'y administra');
select is_empty('select * from my_invites()', 'la invitación se gasta');
select pg_temp.login(6, 'otp');
select claim_email();
select is_empty('select * from my_invites()', 'nadie ve las de otra persona');
select pg_temp.login(4, 'otp');
select claim_email();
select results_eq('select gym_name, role::text from my_invites()', $$values ('A', 'athlete')$$, 'un socio ve la suya');
select accept_my_invite(pg_temp.id(5, 1));
select is(pg_temp.person(4), 'athlete active', 'y entra sin que le acepten');
select pg_temp.login(1);
select update_member((select id from profiles where user_id = pg_temp.id(1, 4)), 'athlete', 'blocked');
reset role;
insert into member_invites (gym_id, email, token_hash) values (pg_temp.id(5, 1), 'u4@t.test', 'x');
set local role authenticated;
select pg_temp.login(4);
select is_empty('select * from my_invites()', 'a quien bloquearon no se le ofrece');
set local role anon;
select throws_ok('select * from my_invites()', '42501', null, 'sin cuenta no hay nada que ver');

select * from finish();
rollback;
