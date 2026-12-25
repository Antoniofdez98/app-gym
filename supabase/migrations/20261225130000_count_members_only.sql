-- Los socios activos son las cuentas de atleta aceptadas y sin bloquear. Las de administración y entrenadores
-- no cuentan: del número de socios activos depende lo que paga cada centro.
create function private.active_members(p_gym uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.profiles where gym_id = p_gym and status = 'active' and role = 'athlete';
$$;

-- El mismo número, para la administración de cada centro. Null si no la lleva quien pregunta.
create function public.count_members(p_gym uuid) returns int
language sql stable security definer set search_path = '' as $$
  select private.active_members(p_gym) where private.has_role(p_gym, 'admin');
$$;
revoke execute on function private.active_members(uuid) from public, anon, authenticated;
revoke execute on function public.count_members(uuid) from public, anon;
grant execute on function public.count_members(uuid) to authenticated;

-- El panel: igual que antes, salvo los socios activos y las altas, que tampoco cuentan al equipo.
create or replace function public.platform_usage() returns table (
  gym_id uuid, name text, active boolean, members int, pending int, new_members int, training int,
  classes_ahead int, results int, last_activity timestamptz, weeks int[]
)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.active, m.members, m.pending, m.new_members, b.training,
    (select count(*)::int from public.class_sessions s where s.gym_id = g.id and s.cancelled_at is null
      and s.starts_at between now() and now() + interval '7 days'),
    (select count(*)::int from public.wod_results r join public.wods w on w.id = r.wod_id
      where w.gym_id = g.id and w.day > current_date - 7),
    b.last_activity, b.weeks
  from public.gyms g
  cross join lateral (
    select private.active_members(g.id) as members,
      count(*) filter (where p.status = 'pending')::int as pending,
      count(*) filter (where p.status = 'active' and p.role = 'athlete' and p.created_at > now() - interval '30 days')::int as new_members
    from public.profiles p where p.gym_id = g.id
  ) m
  cross join lateral (
    select count(distinct k.profile_id) filter (where k.went and k.ago = 0)::int as training,
      max(k.queued_at) as last_activity,
      -- Las visitas de las últimas ocho semanas, de la más antigua a los últimos siete días.
      array(select count(*) filter (where x.n is not null)::int
        from generate_series(7, 0, -1) w (ago)
        left join lateral (select 1 as n from public.class_sessions s join public.bookings r on r.session_id = s.id
          where s.gym_id = g.id and r.status in ('booked', 'attended')
            and s.starts_at <= now() - w.ago * interval '7 days' and s.starts_at > now() - (w.ago + 1) * interval '7 days') x on true
        group by w.ago order by w.ago desc) as weeks
    from (
      select r.profile_id, r.queued_at, r.status in ('booked', 'attended') and s.starts_at <= now() as went,
        floor(extract(epoch from now() - s.starts_at) / 604800)::int as ago
      from public.class_sessions s join public.bookings r on r.session_id = s.id
      where s.gym_id = g.id
    ) k
  ) b
  where private.is_platform_admin()
  order by g.active desc, g.name;
$$;
