-- Constancia de cada atleta: semanas seguidas viniendo y clases hechas.
--
--   * Una clase cuenta igual que en «Dejan de venir»: haber tenido plaza en una que ya ha pasado, salvo
--     que se marcara la falta.
--   * Las semanas en que no vino nadie al gimnasio (vacaciones, obras) no rompen la racha.
--   * La semana en curso suma si ya se ha venido, y si no, todavía no rompe nada.

create function public.get_consistency(p_profile uuid) returns table (
  weeks int, best_weeks int, this_week int, this_year int, total int
)
language sql stable security definer set search_path = '' as $$
  with me as materialized (
    select p.id, p.gym_id, g.timezone as tz, (now() at time zone g.timezone)::date as today
    from public.profiles p join public.gyms g on g.id = p.gym_id
    where p.id = p_profile and p.id in (select private.my_profiles())
  ),
  mine as materialized (
    select (s.starts_at at time zone me.tz)::date as day
    from me
    join public.bookings b on b.profile_id = me.id and b.status in ('booked', 'attended')
    join public.class_sessions s on s.id = b.session_id and s.cancelled_at is null and s.starts_at <= now()
  ),
  my_weeks as (select distinct date_trunc('week', day::timestamp)::date as week from mine),
  -- Todas las semanas desde la primera, con si vine y si vino alguien.
  weeks as materialized (
    select w::date as week, m.week is not null as came
    from me
    cross join lateral generate_series((select min(week) from my_weeks)::timestamp, date_trunc('week', me.today::timestamp), interval '1 week') w
    left join my_weeks m on m.week = w::date
    where m.week is not null or exists (
      select 1 from public.class_sessions s
      where s.gym_id = me.gym_id and s.cancelled_at is null and s.starts_at <= now()
        and s.starts_at >= w at time zone me.tz and s.starts_at < (w + interval '1 week') at time zone me.tz
        and exists (select 1 from public.bookings b where b.session_id = s.id and b.status in ('booked', 'attended')))
  ),
  -- Entre dos faltas, todas las semanas llevan el mismo número.
  runs as (
    select run, count(*) filter (where came)::int as length
    from (select came, count(*) filter (where not came) over (order by week) as run
      from weeks cross join me where came or week < date_trunc('week', me.today::timestamp)::date) r
    group by run
  )
  select coalesce((select length from runs order by run desc limit 1), 0),
    coalesce((select max(length) from runs), 0),
    (select count(*)::int from mine where day >= date_trunc('week', me.today::timestamp)::date),
    (select count(*)::int from mine where day >= date_trunc('year', me.today::timestamp)::date),
    (select count(*)::int from mine)
  from me;
$$;

revoke all on function public.get_consistency(uuid) from public, anon, authenticated;
grant execute on function public.get_consistency(uuid) to authenticated;
