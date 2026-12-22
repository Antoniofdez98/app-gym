-- Socios que dejan de venir, para que el gimnasio los recupere a tiempo.
--
--   * Cuenta como visita haber tenido plaza en una clase que ya ha pasado, salvo que se marcara la
--     falta: así funciona también en los gimnasios que no pasan lista.
--   * Los días en que el gimnasio estuvo parado (vacaciones, obras) no cuentan como ausencia.
--   * Solo lo ve la administración. No se guarda el motivo de nadie, solo cuándo se le contactó.

alter table public.gyms add column absence_days int not null default 14 check (absence_days between 7 and 60);
grant update (absence_days) on public.gyms to authenticated;

-- A quién se ha contactado ya, y hasta cuándo no hace falta volver a verlo en la lista.
create table public.member_followups (
  profile_id uuid primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  contacted_on date not null,
  snoozed_until date not null,
  check (snoozed_until > contacted_on),
  foreign key (gym_id, profile_id) references public.profiles (gym_id, id) on delete cascade
);
create index on public.member_followups (gym_id);

-- ---------------------------------------------------------------------------
-- Cálculo
-- ---------------------------------------------------------------------------

-- Los días que cada persona ha venido desde una fecha, en la hora del gimnasio.
create function private.visits(p_gym uuid, p_since date) returns table (profile_id uuid, day date)
language sql stable security definer set search_path = '' as $$
  select distinct b.profile_id, (s.starts_at at time zone g.timezone)::date
  from public.gyms g
  join public.class_sessions s on s.gym_id = g.id
  join public.bookings b on b.session_id = s.id
  where g.id = p_gym and s.cancelled_at is null and b.status in ('booked', 'attended')
    and s.starts_at <= now() and s.starts_at >= p_since::timestamp at time zone g.timezone;
$$;

-- Sin comprobar permisos: la usan `get_absences` y el aviso semanal.
--   stopped: lleva `absence_days` o más sin venir.
--   never:   tiene tarifa desde hace ese tiempo y no ha venido nunca.
--   less:    en las tres últimas semanas viene la mitad o menos que en las ocho anteriores.
create function private.absences(p_gym uuid) returns table (
  profile_id uuid, full_name text, email text, phone text, kind text, last_visit date, days_away int,
  usual_per_week numeric, recent_per_week numeric, plan_ends_on date, contacted_on date, snoozed_until date
)
language sql stable security definer set search_path = '' as $$
  with g as materialized (
    select id, absence_days, timezone, (now() at time zone timezone)::date as today from public.gyms where id = p_gym
  ),
  v as materialized (select v.* from g cross join lateral private.visits(g.id, g.today - 365) v),
  -- Una sola pasada por las visitas, y no una por socio: con mil fichas se nota.
  counted as materialized (
    select v.profile_id, max(day) as last_visit, min(day) as first_visit,
      count(*) filter (where day between g.today - 21 and g.today - 1) as recent_visits,
      count(*) filter (where day between g.today - 77 and g.today - 22) as usual_visits
    from v cross join g group by v.profile_id
  ),
  -- Cuatro días o más seguidos sin que viniera nadie son una pausa del gimnasio.
  pauses as materialized (
    select before, after from (
      select day as before, lead(day) over (order by day) as after
      from (select day from v union select today from g) o
    ) n where after - before > 4
  ),
  -- Los días que cuentan.
  calendar as materialized (
    select d::date as day from g cross join generate_series(g.today - 365, g.today, interval '1 day') d
    where not exists (select 1 from pauses where d::date > before and d::date < after)
  ),
  people as materialized (
    select p.id, p.full_name, p.email, p.phone, l.last_visit, l.first_visit, l.recent_visits, l.usual_visits, m.started_on, m.ends_on,
      -- Desde cuándo se le echa en falta: a quien se apunta o vuelve se le da tiempo a venir.
      greatest(m.started_on, coalesce(l.last_visit,
        greatest((p.created_at at time zone g.timezone)::date, (select min(first_visit) from counted)))) as since
    from g
    join public.profiles p on p.gym_id = g.id and p.role = 'athlete' and p.status = 'active'
    left join counted l on l.profile_id = p.id
    join lateral (
      select max(c.ends_on) as ends_on,
        -- Una renovación no es empezar: solo si pasó más de un mes sin tarifa.
        max(c.starts_on) filter (where not exists (select 1 from public.memberships o
          where o.profile_id = p.id and o.starts_on < c.starts_on and o.ends_on >= c.starts_on - 30)) as started_on
      from public.memberships c where c.profile_id = p.id and c.starts_on <= g.today
    ) m on true
    -- Quien se quedó sin tarifa hace más de dos meses ya se fue.
    where m.ends_on >= g.today - 60
  ),
  measured as (
    select people.*,
      (select count(*)::int from calendar where day > since) as away,
      (select count(*) from calendar where day between g.today - 21 and g.today - 1) as recent_days,
      (select count(*) from calendar where day between greatest(first_visit, g.today - 77) and g.today - 22) as usual_days
    from people cross join g
  ),
  rated as (
    -- Sin cuatro semanas de costumbre, o dos recientes, no se puede comparar.
    select measured.*,
      case when usual_days >= 28 then round(usual_visits * 7.0 / usual_days, 1) end as usual,
      case when recent_days >= 14 then round(recent_visits * 7.0 / recent_days, 1) end as recent
    from measured
  ),
  sorted as (
    select rated.*, case
      when last_visit is null then case when away >= g.absence_days and ends_on >= g.today then 'never' end
      when away >= g.absence_days then 'stopped'
      when usual >= 1 and recent <= usual / 2 and started_on <= g.today - 21 then 'less' end as kind
    from rated cross join g
  )
  select s.id, s.full_name, s.email, s.phone, s.kind, s.last_visit, s.away, s.usual, s.recent, s.ends_on,
    f.contacted_on, f.snoozed_until
  from sorted s
  cross join g
  left join public.member_followups f on f.profile_id = s.id
  where (s.kind is not null
      -- Tiene plaza en otra clase y no ha faltado desde la última vez: va a volver.
      and not (exists (select 1 from public.bookings b join public.class_sessions c on c.id = b.session_id
          where b.profile_id = s.id and b.status = 'booked' and c.starts_at > now())
        and not exists (select 1 from public.bookings b join public.class_sessions c on c.id = b.session_id
          where b.profile_id = s.id and b.status = 'no_show'
            and (c.starts_at at time zone g.timezone)::date > s.since)))
    -- A quien se contactó se le sigue viendo hasta la fecha elegida, haya vuelto o no.
    or f.snoozed_until > g.today
  order by s.away, lower(s.full_name), s.id;
$$;

-- ---------------------------------------------------------------------------
-- Lo que usa la app
-- ---------------------------------------------------------------------------

create function public.get_absences(p_gym uuid) returns table (
  profile_id uuid, full_name text, email text, phone text, kind text, last_visit date, days_away int,
  usual_per_week numeric, recent_per_week numeric, plan_ends_on date, contacted_on date, snoozed_until date
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.has_role(p_gym, 'admin') then return query select * from private.absences(p_gym); end if;
end;
$$;

-- Apunta que hoy se ha contactado con alguien y lo aparta `p_days` días. Sin días, lo deshace.
create function public.set_followup(p_profile uuid, p_days int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_profile(p_profile);
  v_today date;
begin
  if v_gym is null or not private.has_role(v_gym, 'admin') then raise exception 'not_allowed'; end if;
  if p_days is null then
    delete from public.member_followups where profile_id = p_profile;
    return;
  end if;
  if p_days not between 1 and 180 then raise exception 'invalid_days' using errcode = '23514'; end if;
  v_today := (now() at time zone private.tz(v_gym))::date;
  insert into public.member_followups (profile_id, gym_id, contacted_on, snoozed_until)
  values (p_profile, v_gym, v_today, v_today + p_days)
  on conflict (profile_id) do update
    set contacted_on = excluded.contacted_on, snoozed_until = excluded.snoozed_until;
end;
$$;

-- Para la ficha: la última visita y cuántas en los últimos 30 días.
create function public.get_attendance(p_profile uuid) returns table (last_visit date, last_30_days int)
language sql stable security definer set search_path = '' as $$
  select max(d.day), count(distinct d.day) filter (where d.day > d.today - 30)::int
  from (
    select (s.starts_at at time zone t.tz)::date as day, (now() at time zone t.tz)::date as today
    from (select private.tz(private.gym_of_profile(p_profile)) as tz) t
    join public.bookings b on b.profile_id = p_profile and b.status in ('booked', 'attended')
    join public.class_sessions s on s.id = b.session_id and s.cancelled_at is null and s.starts_at <= now()
  ) d
  where private.has_role(private.gym_of_profile(p_profile), 'admin');
$$;

-- ---------------------------------------------------------------------------
-- Aviso semanal a la administración: los lunes a las 10, en la hora de cada gimnasio
-- ---------------------------------------------------------------------------

alter table public.profiles drop constraint profiles_notifications_off_check,
  add constraint profiles_notifications_off_check
    check (notifications_off <@ array['waitlist', 'class_changes', 'reminder', 'requests', 'absences']);

create function private.notify_absences(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym record;
  v_count int;
begin
  for v_gym in
    select id, name, timezone from public.gyms
    where active and to_char(p_now at time zone timezone, 'ID HH24') = '1 10'
  loop
    select count(*) into v_count from private.absences(v_gym.id)
    where snoozed_until is null or snoozed_until <= (now() at time zone v_gym.timezone)::date;
    if v_count = 0 then continue; end if;
    perform private.notify(p.id, 'absences',
      case v_count when 1 then 'Un socio está dejando de venir' else v_count || ' socios están dejando de venir' end,
      'Mira quién es en ' || v_gym.name || ' y escríbele antes de que lo deje.', '/manage/inactive')
    from public.profiles p where p.gym_id = v_gym.id and p.role = 'admin' and p.status = 'active';
  end loop;
end;
$$;

-- Cada hora, porque no todos los gimnasios tienen la misma.
select cron.schedule('notify-absences', '5 * * * *', 'select private.notify_absences()');

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

-- Se lee y se escribe solo con las funciones de arriba.
alter table public.member_followups enable row level security;
revoke all on public.member_followups from anon, authenticated;
revoke all on function private.visits(uuid, date), private.absences(uuid), private.notify_absences(timestamptz) from public;
revoke all on function public.get_absences(uuid), public.set_followup(uuid, int), public.get_attendance(uuid)
  from public, anon, authenticated;
grant execute on function public.get_absences(uuid), public.set_followup(uuid, int), public.get_attendance(uuid)
  to authenticated;
