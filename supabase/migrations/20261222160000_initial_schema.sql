-- Esquema inicial: socios, tarifas, clases, reservas con lista de espera y WODs.
--
-- Reglas generales:
--   * Las tablas llevan RLS y permisos explícitos por columna.
--   * Todo lo que depende de aforo, plazos o tarifa pasa por funciones
--     `security definer`; la app nunca escribe directamente en `bookings`.
--   * Los errores de negocio se lanzan con un código (p. ej. `not_open_yet`)
--     que la app traduce en `src/lib/errors.ts`.
--   * Orden de bloqueo: primero la clase, después la tarifa.

create extension if not exists pg_cron;

create schema private;

create type public.member_role as enum ('athlete', 'coach', 'admin');
create type public.member_status as enum ('pending', 'active', 'blocked');
create type public.plan_kind as enum ('monthly', 'pack');
create type public.booking_status as enum
  ('booked', 'waitlisted', 'cancelled', 'late_cancelled', 'attended', 'no_show');
create type public.score_type as enum ('time', 'rounds_reps', 'reps', 'weight', 'none');

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.gym_settings (
  id boolean primary key default true check (id),
  name text not null default 'Mi gimnasio' check (char_length(name) between 1 and 60),
  timezone text not null default 'Europe/Madrid',
  booking_open_days int not null default 7 check (booking_open_days between 1 and 60),
  cancel_deadline_minutes int not null default 120 check (cancel_deadline_minutes between 0 and 2880)
);
insert into public.gym_settings default values;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  email text not null,
  phone text check (char_length(phone) <= 30),
  role public.member_role not null default 'athlete',
  status public.member_status not null default 'pending',
  created_at timestamptz not null default now()
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  kind public.plan_kind not null,
  weekly_limit int check (weekly_limit > 0),   -- mensual; null = ilimitada
  credits int check (credits > 0),             -- bono
  valid_days int check (valid_days > 0),       -- bono
  price_cents int not null check (price_cents >= 0),
  active boolean not null default true,
  check (
    (kind = 'monthly' and credits is null and valid_days is null)
    or (kind = 'pack' and credits is not null and valid_days is not null and weekly_limit is null)
  )
);

-- Copia las condiciones de la tarifa para que editarla no cambie lo ya vendido.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  plan_name text not null,
  kind public.plan_kind not null,
  weekly_limit int,
  credits int,
  price_cents int not null,
  starts_on date not null,
  ends_on date not null,
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index on public.memberships (profile_id, ends_on);

create table public.class_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 40),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  active boolean not null default true
);

create table public.class_templates (
  id uuid primary key default gen_random_uuid(),
  class_type_id uuid not null references public.class_types (id),
  coach_id uuid references public.profiles (id) on delete set null,
  weekday int not null check (weekday between 1 and 7),  -- 1 = lunes
  start_time time not null,
  duration_min int not null check (duration_min between 10 and 300),
  capacity int not null check (capacity between 1 and 200),
  active boolean not null default true
);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references public.class_templates (id),
  class_type_id uuid not null references public.class_types (id),
  coach_id uuid references public.profiles (id) on delete set null,
  starts_at timestamptz not null,
  duration_min int not null check (duration_min between 10 and 300),
  capacity int not null check (capacity between 1 and 200),
  cancelled_at timestamptz,
  unique (template_id, starts_at)
);
create index on public.class_sessions (starts_at);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  membership_id uuid not null references public.memberships (id),
  status public.booking_status not null,
  queued_at timestamptz not null default clock_timestamp(),
  promoted_at timestamptz,
  -- Se conserva aunque se vuelva a reservar, para que apuntarse a la lista de
  -- espera y salir no borre una cancelación tardía.
  late_cancelled_at timestamptz,
  unique (session_id, profile_id)
);
create index on public.bookings (profile_id);
create index on public.bookings (membership_id);

create table public.wods (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  class_type_id uuid references public.class_types (id),
  title text not null check (char_length(title) between 1 and 80),
  description text not null check (char_length(description) <= 4000),
  score_type public.score_type not null,
  published boolean not null default false
);
create index on public.wods (day);

create table public.wod_results (
  id uuid primary key default gen_random_uuid(),
  wod_id uuid not null references public.wods (id) on delete cascade,
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  score numeric(8, 2) not null check (score >= 0),       -- segundos, rondas, reps o kg
  extra_reps int not null default 0 check (extra_reps >= 0),
  rx boolean not null default true,
  notes text check (char_length(notes) <= 500),
  unique (wod_id, profile_id)
);

-- ---------------------------------------------------------------------------
-- Funciones internas
-- ---------------------------------------------------------------------------

create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active');
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = auth.uid() and status = 'active' and role in ('coach', 'admin'));
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = auth.uid() and status = 'active' and role = 'admin');
$$;

create function private.tz() returns text
language sql stable security definer set search_path = '' as $$
  select timezone from public.gym_settings;
$$;

-- «Laura Gómez Ruiz» -> «Laura G.»: lo único que ven los demás atletas.
create function private.short_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select split_part(trim(p_name), ' ', 1)
    || coalesce(' ' || left(nullif(split_part(trim(p_name), ' ', 2), ''), 1) || '.', '');
$$;

create function private.handle_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  else
    insert into public.profiles (id, email, full_name, phone) values (
      new.id,
      coalesce(new.email, ''),
      left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(split_part(new.email, '@', 1), ''), 'Sin nombre'), 80),
      left(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), 30)
    );
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_user();
create trigger on_auth_user_email after update of email on auth.users
  for each row execute function private.handle_user();

-- Crea las clases de los próximos días a partir del horario semanal.
create function private.generate_sessions() returns void
language sql security definer set search_path = '' as $$
  insert into public.class_sessions
    (template_id, class_type_id, coach_id, starts_at, duration_min, capacity)
  select t.id, t.class_type_id, t.coach_id, s.starts_at, t.duration_min, t.capacity
  from public.gym_settings g
  cross join generate_series(0, greatest(g.booking_open_days, 14)) as n
  cross join lateral (select (now() at time zone g.timezone)::date + n as day) d
  join public.class_templates t on t.active and t.weekday = extract(isodow from d.day)
  cross join lateral (select (d.day + t.start_time) at time zone g.timezone as starts_at) s
  where s.starts_at > now()
  on conflict (template_id, starts_at) do nothing;
$$;

create function private.generate_sessions_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.generate_sessions();
  return null;
end;
$$;
create trigger templates_generate after insert on public.class_templates
  for each statement execute function private.generate_sessions_trigger();
create trigger settings_generate after update on public.gym_settings
  for each statement execute function private.generate_sessions_trigger();

select cron.schedule('generate-sessions', '0 3 * * *', 'select private.generate_sessions()');

create function private.check_timezone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'invalid_timezone';
  end if;
  return new;
end;
$$;
create trigger settings_timezone before update of timezone on public.gym_settings
  for each row execute function private.check_timezone();

create function private.occupied(p_session uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.bookings
  where session_id = p_session and status in ('booked', 'attended', 'no_show');
$$;

-- Pasa gente de la lista de espera a las plazas libres. La clase debe estar bloqueada.
create function private.promote(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_free int;
begin
  select capacity - private.occupied(id) into v_free from public.class_sessions
  where id = p_session and cancelled_at is null and starts_at > now();
  if coalesce(v_free, 0) <= 0 then return; end if;

  update public.bookings set status = 'booked', promoted_at = now()
  where id in (
    select id from public.bookings
    where session_id = p_session and status = 'waitlisted'
    order by queued_at limit v_free
  );
end;
$$;

create function private.promote_on_capacity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.promote(new.id);
  return null;
end;
$$;
create trigger sessions_capacity after update of capacity on public.class_sessions
  for each row when (new.capacity > old.capacity)
  execute function private.promote_on_capacity();

-- Tarifa con la que un socio puede ir a una clase; lanza el motivo si no hay ninguna.
-- Una cancelación tardía o una falta también consumen la clase.
create function private.pick_membership(p_profile uuid, p_session uuid, p_starts_at timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := private.tz();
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

create function private.release_future_bookings(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_session uuid;
begin
  for v_session in
    select s.id from public.class_sessions s
    where s.starts_at > now() and exists (
      select 1 from public.bookings b
      where b.session_id = s.id and b.profile_id = p_profile and b.status in ('booked', 'waitlisted'))
    order by s.id for update
  loop
    update public.bookings set status = 'cancelled'
    where session_id = v_session and profile_id = p_profile and status in ('booked', 'waitlisted');
    perform private.promote(v_session);
  end loop;
end;
$$;

create function private.lock_score_type() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.wod_results where wod_id = new.id) then
    raise exception 'wod_has_results';
  end if;
  return new;
end;
$$;
create trigger wods_score_type before update of score_type on public.wods
  for each row when (new.score_type <> old.score_type)
  execute function private.lock_score_type();

-- ---------------------------------------------------------------------------
-- API: atletas
-- ---------------------------------------------------------------------------

create function public.get_sessions(
  p_from date default null, p_to date default null, p_id uuid default null, p_mine boolean default false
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
  from public.class_sessions s
  cross join public.gym_settings g
  cross join lateral (select s.starts_at at time zone g.timezone as starts) l
  join public.class_types t on t.id = s.class_type_id
  left join public.profiles c on c.id = s.coach_id
  left join public.bookings b on b.session_id = s.id and b.profile_id = auth.uid()
  where private.is_member()
    and (p_id is null or s.id = p_id)
    and (p_from is null or s.starts_at >= p_from::timestamp at time zone g.timezone)
    and (p_to is null or s.starts_at < (p_to + 1)::timestamp at time zone g.timezone)
    and (not p_mine or b.status <> 'cancelled')
  order by s.starts_at, t.name;
$$;

create function public.get_attendees(p_session uuid) returns table (name text, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select private.short_name(p.full_name), p.id = auth.uid()
  from public.bookings b join public.profiles p on p.id = b.profile_id
  where private.is_member() and b.session_id = p_session
    and b.status in ('booked', 'attended', 'no_show')
  order by b.queued_at;
$$;

-- El personal puede apuntar a otro socio, sin esperar a que se abra la reserva.
create function public.book_class(p_session uuid, p_profile uuid default null)
returns public.booking_status
language plpgsql security definer set search_path = '' as $$
declare
  v_profile uuid := coalesce(p_profile, auth.uid());
  v_for_other boolean := v_profile is distinct from auth.uid();
  v_session public.class_sessions;
  v_settings public.gym_settings;
  v_membership uuid;
  v_status public.booking_status;
begin
  if not private.is_member() or (v_for_other and not private.is_staff()) then
    raise exception 'not_allowed';
  end if;
  if not exists (select 1 from public.profiles where id = v_profile and status = 'active') then
    raise exception 'member_not_active';
  end if;

  select * into v_session from public.class_sessions where id = p_session for update;
  if not found then raise exception 'class_not_found'; end if;
  if v_session.cancelled_at is not null then raise exception 'class_cancelled'; end if;
  if v_session.starts_at <= now() then raise exception 'class_started'; end if;

  select * into v_settings from public.gym_settings;
  if not v_for_other and (v_session.starts_at at time zone v_settings.timezone)::date
      > (now() at time zone v_settings.timezone)::date + v_settings.booking_open_days then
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

-- Si cancela el personal, nunca cuenta como tardía (y perdona una que ya lo fuera).
create function public.cancel_booking(p_booking uuid) returns public.booking_status
language plpgsql security definer set search_path = '' as $$
declare
  v_booking public.bookings;
  v_session public.class_sessions;
  v_deadline timestamptz;
  v_staff boolean := private.is_staff();
  v_status public.booking_status := 'cancelled';
begin
  select * into v_booking from public.bookings where id = p_booking;
  if not found or not private.is_member()
      or (v_booking.profile_id <> auth.uid() and not v_staff) then
    raise exception 'not_allowed';
  end if;

  select * into v_session from public.class_sessions where id = v_booking.session_id for update;
  select * into v_booking from public.bookings where id = p_booking;
  if not found then raise exception 'not_allowed'; end if;
  if v_session.starts_at <= now() then raise exception 'class_started'; end if;

  if v_booking.profile_id <> auth.uid() then
    update public.bookings set status = 'cancelled', late_cancelled_at = null where id = p_booking;
    perform private.promote(v_session.id);
    return 'cancelled';
  end if;

  if v_booking.status not in ('booked', 'waitlisted') then raise exception 'not_cancellable'; end if;

  -- Quien entra desde la lista de espera con el plazo ya vencido puede salir sin penalización.
  select v_session.starts_at - make_interval(mins => cancel_deadline_minutes)
    into v_deadline from public.gym_settings;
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

-- Mensual: usadas esta semana. Bono: usadas en total.
create function public.get_memberships(p_profile uuid default null) returns table (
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
         else bm.kind = 'monthly' and date_trunc('week', s.starts_at at time zone private.tz())
           = date_trunc('week', n.today::timestamp) end)
  from public.memberships m
  cross join (select (now() at time zone private.tz())::date as today) n
  where m.profile_id = coalesce(p_profile, auth.uid())
    and (m.profile_id = auth.uid() or private.is_admin())
  order by m.ends_on desc, m.created_at desc;
$$;

create function public.get_ranking(p_wod uuid) returns table (
  "position" int, name text, is_me boolean, score numeric, extra_reps int, rx boolean
)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.rx desc,
      case when w.score_type = 'time' then r.score else -r.score end, -r.extra_reps)::int,
    private.short_name(p.full_name), p.id = auth.uid(), r.score, r.extra_reps, r.rx
  from public.wod_results r
  join public.wods w on w.id = r.wod_id
  join public.profiles p on p.id = r.profile_id
  where r.wod_id = p_wod and private.is_member() and (w.published or private.is_staff())
  order by 1, 2;
$$;

-- App Store y Google Play exigen poder borrar la cuenta desde la app.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  -- Serializa las bajas de administradores para que siempre quede uno.
  perform 1 from public.gym_settings for update;
  if private.is_admin() and not exists (select 1 from public.profiles
      where role = 'admin' and status = 'active' and id <> auth.uid()) then
    raise exception 'last_admin';
  end if;
  perform private.release_future_bookings(auth.uid());
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- API: gestión
-- ---------------------------------------------------------------------------

create function public.set_attendance(p_booking uuid, p_status public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'not_allowed'; end if;
  if p_status not in ('booked', 'attended', 'no_show') then raise exception 'invalid_status'; end if;
  update public.bookings set status = p_status
  where id = p_booking and status in ('booked', 'attended', 'no_show');
  if not found then raise exception 'not_cancellable'; end if;
end;
$$;

create function public.create_session(
  p_class_type uuid, p_day date, p_time time, p_duration int, p_capacity int, p_coach uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_starts timestamptz := (p_day + p_time) at time zone private.tz();
begin
  if not private.is_staff() then raise exception 'not_allowed'; end if;
  if v_starts <= now() then raise exception 'class_in_past'; end if;
  insert into public.class_sessions (class_type_id, coach_id, starts_at, duration_min, capacity)
  values (p_class_type, p_coach, v_starts, p_duration, p_capacity) returning id into v_id;
  return v_id;
end;
$$;

-- Anular la clase devuelve la sesión a todo el mundo.
create function public.cancel_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'not_allowed'; end if;
  update public.class_sessions set cancelled_at = now()
  where id = p_session and cancelled_at is null;
  if not found then raise exception 'class_not_found'; end if;
  update public.bookings set status = 'cancelled' where session_id = p_session;
end;
$$;

-- Quita un hueco del horario. Las clases futuras con reservas se mantienen: devuelve cuántas.
create function public.remove_template(p_template uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_kept int;
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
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

create function public.assign_membership(
  p_profile uuid, p_plan uuid, p_starts_on date, p_paid boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plans;
  v_id uuid;
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  select * into v_plan from public.plans where id = p_plan and active;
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

create function public.update_member(
  p_profile uuid, p_role public.member_role, p_status public.member_status
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  -- Un administrador no puede quitarse a sí mismo el acceso: así siempre queda uno.
  if p_profile = auth.uid() then raise exception 'cannot_edit_self'; end if;
  update public.profiles set role = p_role, status = p_status where id = p_profile;
  if p_status <> 'active' then perform private.release_future_bookings(p_profile); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member(), private.is_staff(), private.is_admin() to authenticated;
grant execute on all functions in schema public to authenticated;

alter table public.gym_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.memberships enable row level security;
alter table public.class_types enable row level security;
alter table public.class_templates enable row level security;
alter table public.class_sessions enable row level security;
alter table public.bookings enable row level security;
alter table public.wods enable row level security;
alter table public.wod_results enable row level security;

-- El nombre del gimnasio se muestra antes de iniciar sesión.
grant select on public.gym_settings to anon, authenticated;
grant update (name, timezone, booking_open_days, cancel_deadline_minutes) on public.gym_settings to authenticated;
create policy "leer" on public.gym_settings for select to anon, authenticated using (true);
create policy "editar" on public.gym_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
create policy "leer" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
create policy "editar" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

grant select on public.plans to authenticated;
grant insert (name, kind, weekly_limit, credits, valid_days, price_cents) on public.plans to authenticated;
grant update (name, price_cents, active) on public.plans to authenticated;
create policy "administrar" on public.plans for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- La lectura va por get_memberships().
grant select, update (paid, ends_on), delete on public.memberships to authenticated;
create policy "administrar" on public.memberships for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select on public.class_types to authenticated;
grant insert (name, color), update (name, color, active) on public.class_types to authenticated;
create policy "leer" on public.class_types for select to authenticated using ((select private.is_member()));
create policy "crear" on public.class_types for insert to authenticated with check ((select private.is_admin()));
create policy "editar" on public.class_types for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select on public.class_templates to authenticated;
grant insert (class_type_id, coach_id, weekday, start_time, duration_min, capacity)
  on public.class_templates to authenticated;
create policy "leer" on public.class_templates for select to authenticated using ((select private.is_staff()));
create policy "crear" on public.class_templates for insert to authenticated with check ((select private.is_admin()));

grant select, update (capacity, coach_id) on public.class_sessions to authenticated;
create policy "leer" on public.class_sessions for select to authenticated using ((select private.is_member()));
create policy "editar" on public.class_sessions for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

grant select on public.bookings to authenticated;
create policy "leer" on public.bookings for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_staff()));

grant select, delete on public.wods to authenticated;
grant insert (day, class_type_id, title, description, score_type, published),
  update (day, class_type_id, title, description, score_type, published) on public.wods to authenticated;
create policy "leer" on public.wods for select to authenticated
  using ((published and (select private.is_member())) or (select private.is_staff()));
create policy "crear" on public.wods for insert to authenticated with check ((select private.is_staff()));
create policy "editar" on public.wods for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "borrar" on public.wods for delete to authenticated using ((select private.is_staff()));

grant select, delete on public.wod_results to authenticated;
grant insert (wod_id, score, extra_reps, rx, notes), update (score, extra_reps, rx, notes)
  on public.wod_results to authenticated;
create policy "leer" on public.wod_results for select to authenticated using (profile_id = (select auth.uid()));
create policy "crear" on public.wod_results for insert to authenticated
  with check (profile_id = (select auth.uid()) and (select private.is_member())
    and exists (select 1 from public.wods w where w.id = wod_id and w.published and w.score_type <> 'none'));
create policy "editar" on public.wod_results for update to authenticated
  using (profile_id = (select auth.uid()) and (select private.is_member()))
  with check (profile_id = (select auth.uid()));
create policy "borrar" on public.wod_results for delete to authenticated using (profile_id = (select auth.uid()));
