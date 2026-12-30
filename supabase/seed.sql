-- Datos de demostración, solo para desarrollo local (`npx supabase db reset`).
-- Todas las cuentas usan la contraseña «demo1234».

create function pg_temp.demo_user(p_id uuid, p_email text, p_name text) returns void
language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('demo1234', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name), now(), now(),
    '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  values (gen_random_uuid(), p_id, p_id::text, 'email',
    jsonb_build_object('sub', p_id::text, 'email', p_email), now(), now());
$$;

-- «Hoy» es el día del gimnasio, no el del servidor: la app enseña el WOD y las clases de hoy según la zona
-- del centro, y en España, entre las 23:00 (o las 22:00 en verano) y las 0:00 UTC, ya es el día siguiente.
create function pg_temp.today() returns date
language sql stable as $$ select (now() at time zone 'Europe/Madrid')::date $$;

insert into public.gyms (id, name, code, kind) values
  ('00000000-0000-4000-9000-000000000001', 'Box Demo', 'box-demo', 'box'),
  ('00000000-0000-4000-9000-000000000002', 'Norte Training', 'norte', 'gym');

select pg_temp.demo_user('00000000-0000-4000-a000-000000000009', 'plataforma@demo.test', 'Pau Plataforma');
insert into public.platform_admins values ('00000000-0000-4000-a000-000000000009');

select pg_temp.demo_user('00000000-0000-4000-a000-000000000001', 'admin@demo.test', 'Marta Admin');
select pg_temp.demo_user('00000000-0000-4000-a000-000000000002', 'coach@demo.test', 'Dani Coach');
select pg_temp.demo_user('00000000-0000-4000-a000-000000000003', 'atleta@demo.test', 'Lucía Atleta');
select pg_temp.demo_user('00000000-0000-4000-a000-000000000004', 'pendiente@demo.test', 'Pablo Pendiente');
select pg_temp.demo_user(('00000000-0000-4000-a000-0000000001' || lpad(n::text, 2, '0'))::uuid,
  'socio' || n || '@demo.test',
  (array['Iván Soler','Nerea Vidal','Hugo Prieto','Sara Molina','Óscar Peña','Claudia Rey',
    'Marcos Gil','Irene Cano','Rubén Sanz','Alba Nieto','Jorge Luna','Elena Bravo'])[n])
from generate_series(1, 12) n;

-- En los datos de demostración, la ficha en Box Demo tiene el mismo id que la cuenta.
insert into public.profiles (id, user_id, gym_id, email, full_name)
select id, id, '00000000-0000-4000-9000-000000000001', email, raw_user_meta_data ->> 'full_name'
from auth.users where email <> 'plataforma@demo.test';
update public.profiles set status = 'active' where email <> 'pendiente@demo.test';
update public.profiles set role = 'admin' where email = 'admin@demo.test';
update public.profiles set role = 'coach' where email = 'coach@demo.test';

insert into public.plans (gym_id, id, name, kind, weekly_limit, credits, valid_days, price_cents, calendar_month) values
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-b000-000000000001', 'Ilimitada', 'monthly', null, null, null, 7500, false),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-b000-000000000002', '3 días por semana', 'monthly', 3, null, null, 6000, false),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-b000-000000000003', 'Bono 10 clases', 'pack', null, 10, 90, 8000, false),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-b000-000000000005', '12 clases al mes', 'monthly', null, 12, null, 6500, true);

insert into public.memberships
  (profile_id, plan_id, plan_name, kind, weekly_limit, credits, price_cents, starts_on, ends_on, paid)
select p.id, t.id, t.name, t.kind, t.weekly_limit, t.credits, t.price_cents,
  pg_temp.today() - 5, pg_temp.today() + 25, p.email <> 'socio4@demo.test'
from public.profiles p
join public.plans t on t.name = case when p.email = 'atleta@demo.test' then '3 días por semana' else 'Ilimitada' end
where p.status = 'active';

insert into public.class_types (gym_id, id, name, color) values
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-c000-000000000001', 'WOD', '#3B66D0'),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-c000-000000000002', 'Halterofilia', '#C2503A'),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-c000-000000000003', 'Gimnásticos', '#2F7F5F'),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-c000-000000000004', 'Open Box', '#E5A43C');

insert into public.class_templates (gym_id, class_type_id, coach_id, weekday, start_time, duration_min, capacity)
select '00000000-0000-4000-9000-000000000001', ('00000000-0000-4000-c000-00000000000' || c.type)::uuid, '00000000-0000-4000-a000-000000000002',
  d, c.hour, 60, c.capacity
from generate_series(1, 6) d
cross join (values (1, '07:00'::time, 12), (1, '09:30', 12), (4, '13:00', 20), (1, '18:00', 12),
  (2, '19:00', 8), (1, '20:00', 12), (3, '21:00', 10)) c (type, hour, capacity)
where d < 6 or c.hour between '09:00' and '14:00';

-- Ocupación variada; Halterofilia (8 plazas) queda completa y con lista de espera.
insert into public.bookings (session_id, profile_id, membership_id, status, queued_at)
select s.id, p.id, m.id,
  (case when p.n <= s.capacity then 'booked' else 'waitlisted' end)::public.booking_status,
  now() - make_interval(mins => 100 - p.n::int)
from public.class_sessions s
join public.class_types t on t.id = s.class_type_id
cross join (select id, row_number() over (order by email) n from public.profiles where email like 'socio%') p
join public.memberships m on m.profile_id = p.id
where p.n <= case t.name when 'Halterofilia' then 10
  else 2 + (extract(hour from s.starts_at)::int * 5 + extract(day from s.starts_at)::int * 3) % 9 end;

-- Doce semanas de historial, para ver quién deja de venir: Celia lo ha dejado, Bruno viene mucho
-- menos y Vera se apuntó y aún no ha venido.
select pg_temp.demo_user('00000000-0000-4000-a000-000000000301', 'celia@demo.test', 'Celia Ramos');
select pg_temp.demo_user('00000000-0000-4000-a000-000000000302', 'bruno@demo.test', 'Bruno Ferrer');
select pg_temp.demo_user('00000000-0000-4000-a000-000000000303', 'vera@demo.test', 'Vera Campos');
insert into public.profiles (id, user_id, gym_id, email, full_name, phone, status, created_at)
select id, id, '00000000-0000-4000-9000-000000000001', email, raw_user_meta_data ->> 'full_name', '600 000 000', 'active', now() - interval '90 days'
from auth.users where email in ('celia@demo.test', 'bruno@demo.test', 'vera@demo.test');
insert into public.memberships (profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on, paid)
select id, '00000000-0000-4000-b000-000000000001', 'Ilimitada', 'monthly', 7500,
  pg_temp.today() - case full_name when 'Vera Campos' then 20 else 90 end, pg_temp.today() + 9, true
from public.profiles where email in ('celia@demo.test', 'bruno@demo.test', 'vera@demo.test');
insert into public.class_sessions (gym_id, class_type_id, coach_id, starts_at, duration_min, capacity)
select '00000000-0000-4000-9000-000000000001', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000002',
  (pg_temp.today() - n + time '18:00') at time zone 'Europe/Madrid', 60, 12
from generate_series(1, 84) n where extract(isodow from pg_temp.today() - n) < 6;
insert into public.bookings (session_id, profile_id, membership_id, status)
select s.id, p.id, m.id, 'attended'
from public.class_sessions s
cross join lateral (select pg_temp.today() - (s.starts_at at time zone 'Europe/Madrid')::date as ago) d
join public.profiles p on p.gym_id = s.gym_id
join public.memberships m on m.profile_id = p.id
where s.starts_at < now() and s.template_id is null and case p.email
  when 'celia@demo.test' then d.ago >= 18 and d.ago % 2 = 0
  when 'bruno@demo.test' then d.ago between 8 and 10 or (d.ago > 21 and d.ago % 2 = 1)
  when 'atleta@demo.test' then d.ago % 3 = 0
  else p.email like 'socio%' and (d.ago + ascii(right(p.full_name, 1))) % 3 = 0 end;

insert into public.wods (gym_id, id, day, title, description, score_type, published) values
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-d000-000000000001', pg_temp.today(), 'Fran',
    E'21-15-9 por tiempo:\n\nThrusters 43/30 kg\nDominadas\n\nLímite: 10 minutos', 'time', true),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-d000-000000000002', pg_temp.today() - 1, 'Cindy',
    E'AMRAP 20 minutos:\n\n5 dominadas\n10 flexiones\n15 sentadillas', 'rounds_reps', true),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-d000-000000000003', pg_temp.today() + 1, 'Sentadilla trasera 5RM',
    E'20 minutos para encontrar tu 5RM.\n\nDescansa 2-3 minutos entre series.', 'weight', false);
insert into public.wod_results (wod_id, profile_id, score, extra_reps, rx)
select '00000000-0000-4000-d000-000000000001'::uuid, p.id, 170 + p.n * 23, 0, p.n % 3 <> 0
from (select id, row_number() over (order by email desc) n from public.profiles where email like 'socio%') p
where p.n <= 7
union all
select '00000000-0000-4000-d000-000000000002'::uuid, p.id, 22 - p.n, p.n * 3, p.n % 4 <> 0
from (select id, row_number() over (order by email) n from public.profiles where email like 'socio%') p
where p.n <= 8;

-- Segundo gimnasio: Lucía entrena en los dos, y Dani allí es quien administra.
insert into public.profiles (id, user_id, gym_id, email, full_name, role, status) values
  ('00000000-0000-4000-a000-000000000202', '00000000-0000-4000-a000-000000000002',
    '00000000-0000-4000-9000-000000000002', 'coach@demo.test', 'Dani Coach', 'admin', 'active'),
  ('00000000-0000-4000-a000-000000000203', '00000000-0000-4000-a000-000000000003',
    '00000000-0000-4000-9000-000000000002', 'atleta@demo.test', 'Lucía Atleta', 'athlete', 'active');
insert into public.plans (gym_id, id, name, kind, price_cents) values
  ('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-b000-000000000004', 'Tarifa Norte', 'monthly', 5500);
insert into public.memberships (profile_id, plan_id, plan_name, kind, price_cents, starts_on, ends_on, paid)
values ('00000000-0000-4000-a000-000000000203', '00000000-0000-4000-b000-000000000004', 'Tarifa Norte',
  'monthly', 5500, pg_temp.today() - 5, pg_temp.today() + 25, true);
insert into public.class_types (gym_id, id, name, color) values
  ('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-c000-000000000005', 'Hyrox', '#7B4C9C');
insert into public.class_templates (gym_id, class_type_id, weekday, start_time, duration_min, capacity)
select '00000000-0000-4000-9000-000000000002', '00000000-0000-4000-c000-000000000005', d, h::time, 60, 16
from generate_series(1, 7) d, unnest(array['10:00', '19:30']) h;

-- Un aviso del box y unas marcas de Lucía, para ver su evolución.
insert into public.announcements (gym_id, title, body, visible_until) values
  ('00000000-0000-4000-9000-000000000001', 'El sábado, WOD por parejas', 'A las 10:00. Trae a quien quieras: su primera clase es gratis.', pg_temp.today() + 5);
insert into public.personal_records (profile_id, exercise, score_type, score, extra_reps, reps, rx, day)
select '00000000-0000-4000-a000-000000000003', exercise, type::public.score_type, score, extra, reps, rx, pg_temp.today() - ago
from (values
  ('back-squat', 'weight', 60, 0, 5, true, 210), ('back-squat', 'weight', 72.5, 0, 3, true, 150), ('back-squat', 'weight', 80, 0, 1, true, 95),
  ('back-squat', 'weight', 75, 0, 5, true, 30), ('deadlift', 'weight', 100, 0, 1, true, 60),
  ('fran', 'time', 512, 0, null, false, 200), ('fran', 'time', 428, 0, null, true, 120), ('fran', 'time', 371, 0, null, true, 20),
  ('cindy', 'rounds_reps', 16, 12, null, true, 45), ('run-5k', 'time', 1590, 0, null, true, 75), ('strict-pull-ups', 'reps', 6, 0, null, true, 40)
) r (exercise, type, score, extra, reps, rx, ago);

-- Las normas de uso ya están aceptadas, para que las pruebas entren directamente. Las cuentas nuevas las ven.
insert into public.terms_acceptances (user_id, version) select id, private.terms_version() from auth.users;
