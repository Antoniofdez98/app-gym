-- Reservas que se abren por semanas: el día y a la hora elegidos se abre entera la semana siguiente,
-- de lunes a domingo. Sin día elegido todo sigue como hasta ahora: cada clase, unos días antes.
alter table public.gyms
  add column booking_open_weekday int check (booking_open_weekday between 1 and 7), -- 1 = lunes
  add column booking_open_time time not null default '00:00';
grant update (booking_open_weekday, booking_open_time) on public.gyms to authenticated; -- solo la administración, por la política «editar»

-- Cuándo se abren las reservas de las clases de un día.
create function private.opens_at(p_gym public.gyms, p_day date) returns timestamptz
language sql stable set search_path = '' as $$
  select case when p_gym.booking_open_weekday is null
    then (p_day - p_gym.booking_open_days)::timestamp
    else (date_trunc('week', p_day::timestamp)::date - 8 + p_gym.booking_open_weekday) + p_gym.booking_open_time
  end at time zone p_gym.timezone;
$$;
revoke all on function private.opens_at(public.gyms, date) from public;

-- Hasta el domingo de la última semana: la app las enseña enteras.
create or replace function private.generate_sessions(p_gym uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.class_sessions
    (gym_id, template_id, class_type_id, coach_id, starts_at, duration_min, capacity)
  select g.id, t.id, t.class_type_id, t.coach_id, s.starts_at, t.duration_min, t.capacity
  from public.gyms g
  cross join lateral (select (now() at time zone g.timezone)::date as today) n
  cross join lateral (select n.today + greatest(g.booking_open_days, 14) as day) l
  cross join lateral generate_series(0, l.day + 7 - extract(isodow from l.day)::int - n.today) as i
  cross join lateral (select n.today + i as day) d
  join public.class_templates t on t.gym_id = g.id and t.active and t.weekday = extract(isodow from d.day)
  cross join lateral (select (d.day + t.start_time) at time zone g.timezone as starts_at) s
  where g.active and (p_gym is null or g.id = p_gym) and s.starts_at > now()
  on conflict (template_id, starts_at) do nothing;
$$;
select private.generate_sessions();

-- La misma de antes, y además cuándo se abre (`opens_day` y `opens_time`) si aún no se puede reservar.
drop function public.get_sessions(uuid, date, date, uuid, boolean);
create function public.get_sessions(
  p_gym uuid, p_from date default null, p_to date default null, p_id uuid default null,
  p_mine boolean default false
) returns table (
  id uuid, day date, start_time text, end_time text, class_name text, color text, coach_id uuid,
  coach_name text, capacity int, occupied int, waitlisted int, cancelled boolean, started boolean,
  bookable boolean, late_cancel boolean, my_booking_id uuid, my_status public.booking_status,
  my_position int, opens_day date, opens_time text
)
language sql stable security definer set search_path = '' as $$
  select s.id, l.starts::date, to_char(l.starts, 'HH24:MI'),
    to_char(l.starts + make_interval(mins => s.duration_min), 'HH24:MI'),
    t.name, t.color, s.coach_id, private.short_name(c.full_name), s.capacity,
    private.occupied(s.id),
    (select count(*)::int from public.bookings w where w.session_id = s.id and w.status = 'waitlisted'),
    s.cancelled_at is not null,
    s.starts_at <= now(),
    s.cancelled_at is null and s.starts_at > now() and o.opens_at <= now(),
    s.starts_at - make_interval(mins => g.cancel_deadline_minutes) <= now()
      and (b.promoted_at is null
        or b.promoted_at <= s.starts_at - make_interval(mins => g.cancel_deadline_minutes)),
    b.id, b.status,
    case when b.status = 'waitlisted' then
      (select count(*)::int from public.bookings w
       where w.session_id = s.id and w.status = 'waitlisted' and w.queued_at <= b.queued_at) end,
    case when o.opens_at > now() then (o.opens_at at time zone g.timezone)::date end,
    case when o.opens_at > now() then to_char(o.opens_at at time zone g.timezone, 'HH24:MI') end
  from public.gyms g
  join public.profiles me on me.gym_id = g.id and me.user_id = auth.uid()
  join public.class_sessions s on s.gym_id = g.id
  cross join lateral (select s.starts_at at time zone g.timezone as starts) l
  cross join lateral (select private.opens_at(g, l.starts::date) as opens_at) o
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
revoke all on function public.get_sessions(uuid, date, date, uuid, boolean) from public, anon, authenticated;
grant execute on function public.get_sessions(uuid, date, date, uuid, boolean) to authenticated;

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
  if v_profile = v_me
      and private.opens_at(v_gym, (v_session.starts_at at time zone v_gym.timezone)::date) > now() then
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
