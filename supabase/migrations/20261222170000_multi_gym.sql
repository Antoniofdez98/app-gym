-- Varios gimnasios en la misma app, cada uno con sus datos aislados.
--
--   * `gyms` sustituye a `gym_settings`.
--   * Una ficha de `profiles` es una persona EN un gimnasio: la misma cuenta
--     (`user_id`) puede tener ficha en varios, con rol y estado distintos.
--   * Las claves foráneas compuestas (gym_id, id) impiden mezclar gimnasios.
--   * `platform_admins` da de alta gimnasios. No da acceso a los datos de ninguno.

-- ---------------------------------------------------------------------------
-- Se retira lo que daba por hecho un único gimnasio
-- ---------------------------------------------------------------------------

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end;
$$;

drop trigger settings_generate on public.gym_settings;
drop trigger settings_timezone on public.gym_settings;
drop trigger templates_generate on public.class_templates;
drop trigger on_auth_user_created on auth.users;
drop trigger on_auth_user_email on auth.users;
drop function public.get_sessions(date, date, uuid, boolean);
drop function public.get_memberships(uuid);
drop function private.generate_sessions_trigger();
drop function private.generate_sessions();
drop function private.handle_user();
drop function private.is_member();
drop function private.is_staff();
drop function private.is_admin();
drop function private.tz();

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  -- Lo que escriben los socios para unirse, y el final de su enlace: /join/<code>
  code text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(code) between 3 and 30),
  timezone text not null default 'Europe/Madrid',
  booking_open_days int not null default 7 check (booking_open_days between 1 and 60),
  cancel_deadline_minutes int not null default 120 check (cancel_deadline_minutes between 0 and 2880),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- Personas que administrarán un gimnasio en cuanto confirmen ese correo.
create table public.gym_invites (
  gym_id uuid not null references public.gyms (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%'),
  primary key (gym_id, email)
);

-- Una instalación que ya se usaba pasa a ser el primer gimnasio.
insert into public.gyms (name, code, timezone, booking_open_days, cancel_deadline_minutes)
select name, 'box-1', timezone, booking_open_days, cancel_deadline_minutes from public.gym_settings
where exists (select 1 from public.profiles);
drop table public.gym_settings;

alter table public.profiles
  drop constraint profiles_id_fkey,
  alter column id set default gen_random_uuid(),
  add column user_id uuid references auth.users (id) on delete cascade,
  add column gym_id uuid references public.gyms (id);
update public.profiles set user_id = id, gym_id = (select id from public.gyms);
alter table public.profiles
  alter column user_id set not null,
  alter column gym_id set not null,
  add unique (user_id, gym_id),
  add unique (gym_id, id);

alter table public.plans add column gym_id uuid references public.gyms (id);
alter table public.class_types add column gym_id uuid references public.gyms (id);
alter table public.class_templates add column gym_id uuid references public.gyms (id);
alter table public.class_sessions add column gym_id uuid references public.gyms (id);
alter table public.wods add column gym_id uuid references public.gyms (id);
update public.plans set gym_id = (select id from public.gyms);
update public.class_types set gym_id = (select id from public.gyms);
update public.class_templates set gym_id = (select id from public.gyms);
update public.class_sessions set gym_id = (select id from public.gyms);
update public.wods set gym_id = (select id from public.gyms);

alter table public.plans alter column gym_id set not null;
create index on public.plans (gym_id);

alter table public.class_types
  alter column gym_id set not null,
  drop constraint class_types_name_key,
  add unique (gym_id, name),
  add unique (gym_id, id);

alter table public.class_templates
  alter column gym_id set not null,
  drop constraint class_templates_class_type_id_fkey,
  drop constraint class_templates_coach_id_fkey,
  add foreign key (gym_id, class_type_id) references public.class_types (gym_id, id),
  add foreign key (gym_id, coach_id) references public.profiles (gym_id, id) on delete set null (coach_id);
create index on public.class_templates (gym_id);

alter table public.class_sessions
  alter column gym_id set not null,
  drop constraint class_sessions_class_type_id_fkey,
  drop constraint class_sessions_coach_id_fkey,
  add foreign key (gym_id, class_type_id) references public.class_types (gym_id, id),
  add foreign key (gym_id, coach_id) references public.profiles (gym_id, id) on delete set null (coach_id);
create index on public.class_sessions (gym_id, starts_at);
drop index public.class_sessions_starts_at_idx;

alter table public.wods
  alter column gym_id set not null,
  drop constraint wods_class_type_id_fkey,
  add foreign key (gym_id, class_type_id) references public.class_types (gym_id, id);
create index on public.wods (gym_id, day);
drop index public.wods_day_idx;

alter table public.wod_results alter column profile_id drop default;

-- ---------------------------------------------------------------------------
-- Quién es quién
-- ---------------------------------------------------------------------------

-- Gimnasios abiertos donde la persona tiene al menos ese rol y está de alta.
create function private.my_gyms(p_role public.member_role default 'athlete') returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.gym_id from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.user_id = auth.uid() and p.status = 'active' and p.role >= p_role and g.active;
$$;

create function private.has_role(p_gym uuid, p_role public.member_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.my_gyms(p_role) as id where id = p_gym);
$$;

-- Fichas propias utilizables (activas, en gimnasios abiertos).
create function private.my_profiles() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.user_id = auth.uid() and p.status = 'active' and g.active;
$$;

create function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

create function private.tz(p_gym uuid) returns text
language sql stable security definer set search_path = '' as $$
  select timezone from public.gyms where id = p_gym;
$$;

create function private.gym_of_profile(p_profile uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select gym_id from public.profiles where id = p_profile;
$$;

create function private.gym_of_session(p_session uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select gym_id from public.class_sessions where id = p_session;
$$;

-- Nombre y teléfono para una ficha nueva: los de otra ficha suya o los del registro.
create function private.create_profile(
  p_user uuid, p_gym uuid, p_role public.member_role, p_status public.member_status
) returns void
language sql security definer set search_path = '' as $$
  insert into public.profiles (user_id, gym_id, email, full_name, phone, role, status)
  select u.id, p_gym, coalesce(u.email, ''),
    coalesce(o.full_name, left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(u.email, '@', 1), ''), 'Sin nombre'), 80)),
    coalesce(o.phone, left(nullif(trim(u.raw_user_meta_data ->> 'phone'), ''), 30)),
    p_role, p_status
  from auth.users u
  left join lateral (select full_name, phone from public.profiles
    where user_id = u.id order by created_at desc limit 1) o on true
  where u.id = p_user
  on conflict (user_id, gym_id) do nothing;
$$;

-- Solo con el correo confirmado: si no, bastaría con registrarse con el de otra persona.
create function private.claim_invites(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid;
begin
  for v_gym in
    delete from public.gym_invites i using auth.users u
    where u.id = p_user and u.email_confirmed_at is not null and i.email = lower(u.email)
    returning i.gym_id
  loop
    perform private.create_profile(p_user, v_gym, 'admin', 'active');
    update public.profiles set role = 'admin', status = 'active'
    where user_id = p_user and gym_id = v_gym;
  end loop;
end;
$$;

create function private.handle_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid;
begin
  if tg_op = 'INSERT' then
    select id into v_gym from public.gyms
    where active and code = lower(trim(new.raw_user_meta_data ->> 'gym_code'));
    if found then perform private.create_profile(new.id, v_gym, 'athlete', 'pending'); end if;
  else
    update public.profiles set email = coalesce(new.email, '') where user_id = new.id;
  end if;
  perform private.claim_invites(new.id);
  return null;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_user();
create trigger on_auth_user_email after update of email, email_confirmed_at on auth.users
  for each row when (new.email is distinct from old.email
    or new.email_confirmed_at is distinct from old.email_confirmed_at)
  execute function private.handle_user();

-- ---------------------------------------------------------------------------
-- Clases
-- ---------------------------------------------------------------------------

-- Sin gimnasio, los genera para todos (tarea diaria).
create function private.generate_sessions(p_gym uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.class_sessions
    (gym_id, template_id, class_type_id, coach_id, starts_at, duration_min, capacity)
  select g.id, t.id, t.class_type_id, t.coach_id, s.starts_at, t.duration_min, t.capacity
  from public.gyms g
  cross join generate_series(0, greatest(g.booking_open_days, 14)) as n
  cross join lateral (select (now() at time zone g.timezone)::date + n as day) d
  join public.class_templates t on t.gym_id = g.id and t.active and t.weekday = extract(isodow from d.day)
  cross join lateral (select (d.day + t.start_time) at time zone g.timezone as starts_at) s
  where g.active and (p_gym is null or g.id = p_gym) and s.starts_at > now()
  on conflict (template_id, starts_at) do nothing;
$$;

create function private.generate_sessions_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'gyms' then perform private.generate_sessions(new.id);
  else perform private.generate_sessions(new.gym_id);
  end if;
  return null;
end;
$$;
create trigger templates_generate after insert on public.class_templates
  for each row execute function private.generate_sessions_trigger();
create trigger gyms_generate after update of booking_open_days, active on public.gyms
  for each row execute function private.generate_sessions_trigger();
create trigger gyms_timezone before insert or update of timezone on public.gyms
  for each row execute function private.check_timezone();

create or replace function private.pick_membership(p_profile uuid, p_session uuid, p_starts_at timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := private.tz(private.gym_of_profile(p_profile));
  v_day date := (p_starts_at at time zone v_tz)::date;
  v_week date := date_trunc('week', v_day)::date;
  v_membership public.memberships;
  v_used int;
  v_any boolean := false;
begin
  for v_membership in
    select * from public.memberships
    where profile_id = p_profile and v_day between starts_on and ends_on
    order by kind, ends_on, id  -- primero mensuales, luego el bono que caduca antes
    for update
  loop
    v_any := true;
    if v_membership.kind = 'monthly' then
      if v_membership.weekly_limit is null then return v_membership.id; end if;
      select count(*) into v_used
      from public.bookings b
      join public.memberships m on m.id = b.membership_id
      join public.class_sessions s on s.id = b.session_id
      where b.profile_id = p_profile and m.kind = 'monthly' and b.session_id <> p_session
        and b.status <> 'cancelled'
        and date_trunc('week', s.starts_at at time zone v_tz)::date = v_week;
      if v_used < v_membership.weekly_limit then return v_membership.id; end if;
    else
      select count(*) into v_used from public.bookings
      where membership_id = v_membership.id and session_id <> p_session and status <> 'cancelled';
      if v_used < v_membership.credits then return v_membership.id; end if;
    end if;
  end loop;

  if v_any then raise exception 'plan_limit_reached'; end if;
  raise exception 'no_membership';
end;
$$;

create function public.get_sessions(
  p_gym uuid, p_from date default null, p_to date default null, p_id uuid default null,
  p_mine boolean default false
) returns table (
  id uuid, day date, start_time text, end_time text, class_name text, color text, coach_id uuid,
  coach_name text, capacity int, occupied int, waitlisted int, cancelled boolean, started boolean,
  bookable boolean, late_cancel boolean, my_booking_id uuid, my_status public.booking_status,
  my_position int
)
language sql stable security definer set search_path = '' as $$
  select s.id, l.starts::date, to_char(l.starts, 'HH24:MI'),
    to_char(l.starts + make_interval(mins => s.duration_min), 'HH24:MI'),
    t.name, t.color, s.coach_id, private.short_name(c.full_name), s.capacity,
    private.occupied(s.id),
    (select count(*)::int from public.bookings w where w.session_id = s.id and w.status = 'waitlisted'),
    s.cancelled_at is not null,
    s.starts_at <= now(),
    s.cancelled_at is null and s.starts_at > now()
      and l.starts::date <= (now() at time zone g.timezone)::date + g.booking_open_days,
    s.starts_at - make_interval(mins => g.cancel_deadline_minutes) <= now()
      and (b.promoted_at is null
        or b.promoted_at <= s.starts_at - make_interval(mins => g.cancel_deadline_minutes)),
    b.id, b.status,
    case when b.status = 'waitlisted' then
      (select count(*)::int from public.bookings w
       where w.session_id = s.id and w.status = 'waitlisted' and w.queued_at <= b.queued_at) end
  from public.gyms g
  join public.profiles me on me.gym_id = g.id and me.user_id = auth.uid()
  join public.class_sessions s on s.gym_id = g.id
  cross join lateral (select s.starts_at at time zone g.timezone as starts) l
  join public.class_types t on t.id = s.class_type_id
  left join public.profiles c on c.id = s.coach_id
  left join public.bookings b on b.session_id = s.id and b.profile_id = me.id
  where g.id = p_gym and private.has_role(p_gym, 'athlete')
    and (p_id is null or s.id = p_id)
    and (p_from is null or s.starts_at >= p_from::timestamp at time zone g.timezone)
    and (p_to is null or s.starts_at < (p_to + 1)::timestamp at time zone g.timezone)
    and (not p_mine or b.status <> 'cancelled')
  order by s.starts_at, t.name;
$$;

create or replace function public.get_attendees(p_session uuid) returns table (name text, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select private.short_name(p.full_name), p.user_id = auth.uid()
  from public.bookings b join public.profiles p on p.id = b.profile_id
  where private.has_role(private.gym_of_session(p_session), 'athlete') and b.session_id = p_session
    and b.status in ('booked', 'attended', 'no_show')
  order by b.queued_at;
$$;

create or replace function public.book_class(p_session uuid, p_profile uuid default null)
returns public.booking_status
language plpgsql security definer set search_path = '' as $$
declare
  v_gym public.gyms;
  v_me uuid;
  v_profile uuid;
  v_session public.class_sessions;
  v_membership uuid;
  v_status public.booking_status;
begin
  select * into v_gym from public.gyms where id = private.gym_of_session(p_session);
  if not found or not private.has_role(v_gym.id, 'athlete') then raise exception 'not_allowed'; end if;
  select id into v_me from public.profiles where gym_id = v_gym.id and user_id = auth.uid();
  v_profile := coalesce(p_profile, v_me);
  if v_profile <> v_me and not private.has_role(v_gym.id, 'coach') then
    raise exception 'not_allowed';
  end if;
  if not exists (select 1 from public.profiles
      where id = v_profile and gym_id = v_gym.id and status = 'active') then
    raise exception 'member_not_active';
  end if;

  select * into v_session from public.class_sessions where id = p_session for update;
  if not found then raise exception 'class_not_found'; end if;
  if v_session.cancelled_at is not null then raise exception 'class_cancelled'; end if;
  if v_session.starts_at <= now() then raise exception 'class_started'; end if;
  if v_profile = v_me and (v_session.starts_at at time zone v_gym.timezone)::date
      > (now() at time zone v_gym.timezone)::date + v_gym.booking_open_days then
    raise exception 'not_open_yet';
  end if;
  if exists (select 1 from public.bookings where session_id = p_session and profile_id = v_profile
      and status not in ('cancelled', 'late_cancelled')) then
    raise exception 'already_booked';
  end if;

  v_membership := private.pick_membership(v_profile, p_session, v_session.starts_at);
  v_status := case when private.occupied(p_session) < v_session.capacity
    then 'booked' else 'waitlisted' end;

  insert into public.bookings (session_id, profile_id, membership_id, status)
  values (p_session, v_profile, v_membership, v_status)
  on conflict (session_id, profile_id) do update
    set membership_id = excluded.membership_id, status = excluded.status,
        queued_at = excluded.queued_at, promoted_at = null;
  return v_status;
end;
$$;

create or replace function public.cancel_booking(p_booking uuid) returns public.booking_status
language plpgsql security definer set search_path = '' as $$
declare
  v_booking public.bookings;
  v_session public.class_sessions;
  v_deadline timestamptz;
  v_own boolean;
  v_status public.booking_status := 'cancelled';
begin
  select * into v_booking from public.bookings where id = p_booking;
  v_own := v_booking.profile_id in (select private.my_profiles());
  if not found or not (v_own or private.has_role(private.gym_of_session(v_booking.session_id), 'coach')) then
    raise exception 'not_allowed';
  end if;

  select * into v_session from public.class_sessions where id = v_booking.session_id for update;
  select * into v_booking from public.bookings where id = p_booking;
  if not found then raise exception 'not_allowed'; end if;
  if v_session.starts_at <= now() then raise exception 'class_started'; end if;

  if not v_own then
    update public.bookings set status = 'cancelled', late_cancelled_at = null where id = p_booking;
    perform private.promote(v_session.id);
    return 'cancelled';
  end if;

  if v_booking.status not in ('booked', 'waitlisted') then raise exception 'not_cancellable'; end if;

  -- Quien entra desde la lista de espera con el plazo ya vencido puede salir sin penalización.
  select v_session.starts_at - make_interval(mins => cancel_deadline_minutes)
    into v_deadline from public.gyms where id = v_session.gym_id;
  if v_booking.late_cancelled_at is not null
      or (v_booking.status = 'booked' and now() >= v_deadline
        and (v_booking.promoted_at is null or v_booking.promoted_at <= v_deadline)) then
    v_status := 'late_cancelled';
  end if;

  update public.bookings set status = v_status,
    late_cancelled_at = case when v_status = 'late_cancelled'
      then coalesce(late_cancelled_at, now()) end
  where id = p_booking;
  perform private.promote(v_session.id);
  return v_status;
end;
$$;

create or replace function public.set_attendance(p_booking uuid, p_status public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.bookings where id = p_booking
      and private.has_role(private.gym_of_session(session_id), 'coach')) then
    raise exception 'not_allowed';
  end if;
  if p_status not in ('booked', 'attended', 'no_show') then raise exception 'invalid_status'; end if;
  update public.bookings set status = p_status
  where id = p_booking and status in ('booked', 'attended', 'no_show');
  if not found then raise exception 'not_cancellable'; end if;
end;
$$;

create or replace function public.create_session(
  p_class_type uuid, p_day date, p_time time, p_duration int, p_capacity int, p_coach uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_gym uuid := (select gym_id from public.class_types where id = p_class_type);
  v_starts timestamptz := (p_day + p_time) at time zone private.tz(v_gym);
begin
  if v_gym is null or not private.has_role(v_gym, 'coach') then raise exception 'not_allowed'; end if;
  if v_starts <= now() then raise exception 'class_in_past'; end if;
  insert into public.class_sessions (gym_id, class_type_id, coach_id, starts_at, duration_min, capacity)
  values (v_gym, p_class_type, p_coach, v_starts, p_duration, p_capacity) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cancel_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role(private.gym_of_session(p_session), 'coach') then
    raise exception 'not_allowed';
  end if;
  update public.class_sessions set cancelled_at = now()
  where id = p_session and cancelled_at is null;
  if not found then raise exception 'class_not_found'; end if;
  update public.bookings set status = 'cancelled' where session_id = p_session;
end;
$$;

create or replace function public.remove_template(p_template uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_kept int;
begin
  if not exists (select 1 from public.class_templates
      where id = p_template and private.has_role(gym_id, 'admin')) then
    raise exception 'not_allowed';
  end if;
  update public.class_templates set active = false where id = p_template;
  perform 1 from public.class_sessions
  where template_id = p_template and starts_at > now() order by id for update;
  delete from public.class_sessions s
  where s.template_id = p_template and s.starts_at > now()
    and not exists (select 1 from public.bookings b
      where b.session_id = s.id and b.status <> 'cancelled');
  select count(*) into v_kept from public.class_sessions
  where template_id = p_template and starts_at > now();
  return v_kept;
end;
$$;

-- ---------------------------------------------------------------------------
-- Socios, tarifas y WOD
-- ---------------------------------------------------------------------------

create function public.get_memberships(p_profile uuid) returns table (
  id uuid, plan_name text, kind public.plan_kind, weekly_limit int, credits int, price_cents int,
  starts_on date, ends_on date, paid boolean, current boolean, used int
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.plan_name, m.kind, m.weekly_limit, m.credits, m.price_cents, m.starts_on,
    m.ends_on, m.paid, n.today between m.starts_on and m.ends_on,
    (select count(*)::int
     from public.bookings b
     join public.memberships bm on bm.id = b.membership_id
     join public.class_sessions s on s.id = b.session_id
     where b.profile_id = m.profile_id and b.status <> 'cancelled'
       and case when m.kind = 'pack' then bm.id = m.id
         else bm.kind = 'monthly' and date_trunc('week', s.starts_at at time zone n.tz)
           = date_trunc('week', n.today::timestamp) end)
  from public.memberships m
  cross join lateral (select private.tz(private.gym_of_profile(p_profile)) as tz) z
  cross join lateral (select z.tz, (now() at time zone z.tz)::date as today) n
  where m.profile_id = p_profile
    and (p_profile in (select private.my_profiles())
      or private.has_role(private.gym_of_profile(p_profile), 'admin'))
  order by m.ends_on desc, m.created_at desc;
$$;

create or replace function public.assign_membership(
  p_profile uuid, p_plan uuid, p_starts_on date, p_paid boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_profile(p_profile);
  v_plan public.plans;
  v_id uuid;
begin
  if v_gym is null or not private.has_role(v_gym, 'admin') then raise exception 'not_allowed'; end if;
  select * into v_plan from public.plans where id = p_plan and gym_id = v_gym and active;
  if not found then raise exception 'plan_not_found'; end if;
  insert into public.memberships (profile_id, plan_id, plan_name, kind, weekly_limit, credits,
    price_cents, starts_on, ends_on, paid)
  values (p_profile, v_plan.id, v_plan.name, v_plan.kind, v_plan.weekly_limit, v_plan.credits,
    v_plan.price_cents, p_starts_on,
    case when v_plan.kind = 'monthly' then (p_starts_on + interval '1 month')::date - 1
      else p_starts_on + v_plan.valid_days - 1 end,
    p_paid)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_member(
  p_profile uuid, p_role public.member_role, p_status public.member_status
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role(private.gym_of_profile(p_profile), 'admin') then
    raise exception 'not_allowed';
  end if;
  -- Un administrador no puede quitarse a sí mismo el acceso: así siempre queda uno.
  if p_profile in (select private.my_profiles()) then raise exception 'cannot_edit_self'; end if;
  update public.profiles set role = p_role, status = p_status where id = p_profile;
  if p_status <> 'active' then perform private.release_future_bookings(p_profile); end if;
end;
$$;

create or replace function public.get_ranking(p_wod uuid) returns table (
  "position" int, name text, is_me boolean, score numeric, extra_reps int, rx boolean
)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.rx desc,
      case when w.score_type = 'time' then r.score else -r.score end, -r.extra_reps)::int,
    private.short_name(p.full_name), p.user_id = auth.uid(), r.score, r.extra_reps, r.rx
  from public.wod_results r
  join public.wods w on w.id = r.wod_id
  join public.profiles p on p.id = r.profile_id
  where r.wod_id = p_wod and private.has_role(w.gym_id, 'athlete')
    and (w.published or private.has_role(w.gym_id, 'coach'))
  order by 1, 2;
$$;

-- ---------------------------------------------------------------------------
-- Cuentas: unirse a un gimnasio y borrarse
-- ---------------------------------------------------------------------------

-- Para confirmar «Te unes a …» antes de registrarse. Hay que saber el código.
create function public.gym_by_code(p_code text) returns text
language sql stable security definer set search_path = '' as $$
  select name from public.gyms where active and code = lower(trim(p_code));
$$;

create function public.join_gym(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  select id into v_gym from public.gyms where active and code = lower(trim(p_code));
  if not found then raise exception 'gym_not_found'; end if;
  if exists (select 1 from public.profiles where user_id = auth.uid() and gym_id = v_gym) then
    raise exception 'already_member';
  end if;
  perform private.create_profile(auth.uid(), v_gym, 'athlete', 'pending');
  return v_gym;
end;
$$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  -- Serializa las bajas de administradores para que siempre quede uno en cada gimnasio.
  perform 1 from public.gyms where id in (select private.my_gyms('admin')) order by id for update;
  if exists (select 1 from private.my_gyms('admin') as gym where not exists (
      select 1 from public.profiles p where p.gym_id = gym and p.role = 'admin'
        and p.status = 'active' and p.user_id <> auth.uid())) then
    raise exception 'last_admin';
  end if;
  if private.is_platform_admin() then
    lock table public.platform_admins in share row exclusive mode;
    if not exists (select 1 from public.platform_admins where user_id <> auth.uid()) then
      raise exception 'last_platform_admin';
    end if;
  end if;
  for v_id in select id from public.profiles where user_id = auth.uid() loop
    perform private.release_future_bookings(v_id);
  end loop;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- API: plataforma
-- ---------------------------------------------------------------------------

create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin();
$$;

create function public.list_gyms() returns table (
  id uuid, name text, code text, active boolean, members int, admins text[], invited text[]
)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.code, g.active,
    (select count(*)::int from public.profiles p where p.gym_id = g.id and p.status = 'active'),
    array(select p.email from public.profiles p
      where p.gym_id = g.id and p.role = 'admin' and p.status = 'active' order by 1),
    array(select i.email from public.gym_invites i where i.gym_id = g.id order by 1)
  from public.gyms g
  where private.is_platform_admin()
  order by g.active desc, g.name;
$$;

create function public.add_gym_admin(p_gym uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  insert into public.gym_invites (gym_id, email) values (p_gym, v_email) on conflict do nothing;
  -- Si ya tiene cuenta, no hace falta esperar.
  perform private.claim_invites(id) from auth.users where lower(email) = v_email;
end;
$$;

create function public.create_gym(p_name text, p_code text, p_admin_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  insert into public.gyms (name, code) values (trim(p_name), lower(trim(p_code))) returning id into v_id;
  perform public.add_gym_admin(v_id, p_admin_email);
  return v_id;
end;
$$;

create function public.set_gym_active(p_gym uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  update public.gyms set active = p_active where id = p_gym;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.gyms, public.platform_admins, public.gym_invites from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, authenticated;
grant execute on function private.my_gyms(public.member_role), private.my_profiles(),
  private.gym_of_profile(uuid), private.gym_of_session(uuid) to authenticated;
grant execute on all functions in schema public to authenticated;
grant execute on function public.gym_by_code(text) to anon;

alter table public.gyms enable row level security;
alter table public.platform_admins enable row level security;  -- sin políticas: solo por funciones
alter table public.gym_invites enable row level security;

grant select on public.gyms to authenticated;
grant update (name, timezone, booking_open_days, cancel_deadline_minutes) on public.gyms to authenticated;
create policy "leer" on public.gyms for select to authenticated
  using (id in (select gym_id from public.profiles where user_id = (select auth.uid())));
create policy "editar" on public.gyms for update to authenticated
  using (id in (select private.my_gyms('admin'))) with check (id in (select private.my_gyms('admin')));

create policy "leer" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or gym_id in (select private.my_gyms('coach')));
create policy "editar" on public.profiles for update to authenticated
  using (user_id = (select auth.uid()) or gym_id in (select private.my_gyms('admin')))
  with check (user_id = (select auth.uid()) or gym_id in (select private.my_gyms('admin')));

grant insert (gym_id) on public.plans, public.class_types, public.class_templates, public.wods to authenticated;
create policy "administrar" on public.plans for all to authenticated
  using (gym_id in (select private.my_gyms('admin'))) with check (gym_id in (select private.my_gyms('admin')));

create policy "administrar" on public.memberships for all to authenticated
  using (private.gym_of_profile(profile_id) in (select private.my_gyms('admin')))
  with check (private.gym_of_profile(profile_id) in (select private.my_gyms('admin')));

create policy "leer" on public.class_types for select to authenticated
  using (gym_id in (select private.my_gyms()));
create policy "crear" on public.class_types for insert to authenticated
  with check (gym_id in (select private.my_gyms('admin')));
create policy "editar" on public.class_types for update to authenticated
  using (gym_id in (select private.my_gyms('admin'))) with check (gym_id in (select private.my_gyms('admin')));

create policy "leer" on public.class_templates for select to authenticated
  using (gym_id in (select private.my_gyms('coach')));
create policy "crear" on public.class_templates for insert to authenticated
  with check (gym_id in (select private.my_gyms('admin')));

create policy "leer" on public.class_sessions for select to authenticated
  using (gym_id in (select private.my_gyms()));
create policy "editar" on public.class_sessions for update to authenticated
  using (gym_id in (select private.my_gyms('coach'))) with check (gym_id in (select private.my_gyms('coach')));

create policy "leer" on public.bookings for select to authenticated
  using (profile_id in (select private.my_profiles())
    or private.gym_of_session(session_id) in (select private.my_gyms('coach')));

create policy "leer" on public.wods for select to authenticated
  using ((published and gym_id in (select private.my_gyms())) or gym_id in (select private.my_gyms('coach')));
create policy "crear" on public.wods for insert to authenticated
  with check (gym_id in (select private.my_gyms('coach')));
create policy "editar" on public.wods for update to authenticated
  using (gym_id in (select private.my_gyms('coach'))) with check (gym_id in (select private.my_gyms('coach')));
create policy "borrar" on public.wods for delete to authenticated
  using (gym_id in (select private.my_gyms('coach')));

grant insert (profile_id) on public.wod_results to authenticated;
create policy "leer" on public.wod_results for select to authenticated
  using (profile_id in (select private.my_profiles()));
create policy "crear" on public.wod_results for insert to authenticated
  with check (profile_id in (select private.my_profiles())
    and exists (select 1 from public.wods w where w.id = wod_id and w.published and w.score_type <> 'none'
      and w.gym_id = private.gym_of_profile(profile_id)));
create policy "editar" on public.wod_results for update to authenticated
  using (profile_id in (select private.my_profiles())) with check (profile_id in (select private.my_profiles()));
create policy "borrar" on public.wod_results for delete to authenticated
  using (profile_id in (select private.my_profiles()));
