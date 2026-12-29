-- Lo que la prueba de rendimiento encontró en el servidor.

-- `get_memberships` se pide cada vez que se abre la app y era la consulta más lenta del arranque. Para contar las
-- clases gastadas de cada tarifa volvía a leer las reservas de la persona y, por cada reserva, a preguntar la zona
-- horaria del centro. Ahora la zona horaria y las reservas se leen una sola vez. Devuelve lo mismo.
create or replace function public.get_memberships(p_profile uuid) returns table (
  id uuid, plan_name text, kind public.plan_kind, weekly_limit int, credits int, price_cents int,
  starts_on date, ends_on date, paid boolean, current boolean, used int,
  paid_with text, subscription_id uuid, online_status text, renews boolean, class_names text[]
)
language sql stable security definer set search_path = '' as $$
  -- `materialized`: sin él, Postgres copia la llamada a cada sitio donde se usa el resultado.
  with z as materialized (
    select private.tz(private.gym_of_profile(p_profile)) as tz
  ), n as materialized (
    select z.tz, (now() at time zone z.tz)::date as today from z
  ), booked as materialized (
    select b.membership_id, bm.kind, c.class_type_id, c.starts_at
    from public.bookings b
    join public.memberships bm on bm.id = b.membership_id
    join public.class_sessions c on c.id = b.session_id
    where b.profile_id = p_profile and b.status <> 'cancelled'
      and not (b.status = 'waitlisted' and c.starts_at <= now())
  )
  select m.id, m.plan_name, m.kind, m.weekly_limit, m.credits, m.price_cents, m.starts_on,
    m.ends_on, m.paid, n.today between m.starts_on and m.ends_on,
    (select count(*)::int
     from booked b
     where case when m.credits is not null then b.membership_id = m.id
       else b.kind = 'monthly' and (p.class_type_ids is null or b.class_type_id = any (p.class_type_ids))
         and date_trunc('week', b.starts_at at time zone n.tz) = date_trunc('week', n.today::timestamp) end),
    m.paid_with, m.subscription_id, o.status,
    not m.paid and o.status is null and coalesce(private.is_live(s.status), false),
    case when p.class_type_ids is not null then
      array(select c.name from public.class_types c where c.id = any (p.class_type_ids) order by c.name) end
  from public.memberships m
  join public.plans p on p.id = m.plan_id
  cross join n
  left join public.subscriptions s on s.id = m.subscription_id
  left join lateral (select y.status from public.payments y where y.membership_id = m.id
    order by y.created_at desc limit 1) o on true
  where m.profile_id = p_profile
    and (p_profile in (select private.my_profiles())
      or private.has_role(private.gym_of_profile(p_profile), 'admin'))
  order by m.ends_on desc, m.created_at desc;
$$;

-- Al borrar una ficha, Postgres comprueba que no la usa ninguna clase (como entrenador) ni ningún resultado. Sin
-- índice, cada ficha borrada recorre esas dos tablas enteras, que son de las que más crecen.
create index class_sessions_coach_id_idx on public.class_sessions (coach_id) where coach_id is not null;
create index wod_results_profile_id_idx on public.wod_results (profile_id);
