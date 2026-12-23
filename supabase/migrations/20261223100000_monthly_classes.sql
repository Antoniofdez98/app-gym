-- Tarifas como las venden los gimnasios.
--
--   * Una mensualidad puede traer un número de clases, que se gasta como el de un bono y no pasa al mes
--     siguiente. Va en `credits`: son las de esa contratación, no las del mes en que cae cada clase.
--   * `calendar_month`: al asignarla acaba el último día del mes en que empieza. Las que se cobran solas
--     por la app siguen el mes del cobro.
--   * `class_type_ids`: las actividades que incluye; null = todas. No se copia a lo contratado, como el
--     resto de condiciones: así, al añadir una actividad, vale también para quien ya tiene la tarifa.

alter table public.plans
  add column calendar_month boolean not null default false,
  add column class_type_ids uuid[] check (cardinality(class_type_ids) > 0 and array_position(class_type_ids, null) is null),
  drop constraint plans_check,
  add constraint plans_check check (
    (kind = 'monthly' and valid_days is null and (credits is null or weekly_limit is null))
    or (kind = 'pack' and credits is not null and valid_days is not null and weekly_limit is null and not calendar_month)
  );
grant insert (calendar_month, class_type_ids), update (class_type_ids) on public.plans to authenticated;

-- Una lista no puede tener clave foránea: aquí se comprueba que las actividades son del gimnasio.
create function private.check_plan_class_types() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.class_type_ids) as t (id)
      where not exists (select 1 from public.class_types c where c.id = t.id and c.gym_id = new.gym_id)) then
    raise exception 'class_type_not_found';
  end if;
  return new;
end;
$$;
create trigger plans_class_types before insert or update of class_type_ids on public.plans
  for each row when (new.class_type_ids is not null) execute function private.check_plan_class_types();

-- Las cuotas automáticas crean la tarifa de cada mes sin decir cuántas clases trae.
create function private.fill_monthly_credits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select credits into new.credits from public.plans where id = new.plan_id;
  return new;
end;
$$;
create trigger memberships_credits before insert on public.memberships
  for each row when (new.kind = 'monthly' and new.credits is null) execute function private.fill_monthly_credits();

create or replace function private.pick_membership(p_profile uuid, p_session uuid, p_starts_at timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := private.tz(private.gym_of_profile(p_profile));
  v_day date := (p_starts_at at time zone v_tz)::date;
  v_week date := date_trunc('week', v_day)::date;
  v_type uuid := (select class_type_id from public.class_sessions where id = p_session);
  v_membership public.memberships;
  v_types uuid[];
  v_used int;
  v_any boolean := false;
  v_covered boolean := false;
begin
  for v_membership in
    select m.* from public.memberships m join public.plans p on p.id = m.plan_id
    where m.profile_id = p_profile and v_day between m.starts_on and m.ends_on
    -- Primero mensuales, luego el bono que caduca antes. A igualdad, la que sirve para menos cosas.
    order by m.kind, p.class_type_ids is null, m.ends_on, m.id
    for update of m
  loop
    v_any := true;
    select class_type_ids into v_types from public.plans where id = v_membership.plan_id;
    continue when v_type <> all (v_types);
    v_covered := true;
    if v_membership.credits is not null then
      select count(*) into v_used
      from public.bookings b
      join public.class_sessions s on s.id = b.session_id
      where b.membership_id = v_membership.id and b.session_id <> p_session
        and b.status <> 'cancelled' and not (b.status = 'waitlisted' and s.starts_at <= now());
      if v_used < v_membership.credits then return v_membership.id; end if;
    else
      if v_membership.weekly_limit is null then return v_membership.id; end if;
      select count(*) into v_used
      from public.bookings b
      join public.memberships m on m.id = b.membership_id
      join public.class_sessions s on s.id = b.session_id
      where b.profile_id = p_profile and m.kind = 'monthly' and b.session_id <> p_session
        and b.status <> 'cancelled' and not (b.status = 'waitlisted' and s.starts_at <= now())
        and (v_types is null or s.class_type_id = any (v_types))
        and date_trunc('week', s.starts_at at time zone v_tz)::date = v_week;
      if v_used < v_membership.weekly_limit then return v_membership.id; end if;
    end if;
  end loop;

  if v_covered then raise exception 'plan_limit_reached'; end if;
  if v_any then raise exception 'plan_excludes_class'; end if;
  raise exception 'no_membership';
end;
$$;

-- `class_names`: las actividades que incluye; null = todas.
drop function public.get_memberships(uuid);
create function public.get_memberships(p_profile uuid) returns table (
  id uuid, plan_name text, kind public.plan_kind, weekly_limit int, credits int, price_cents int,
  starts_on date, ends_on date, paid boolean, current boolean, used int,
  paid_with text, subscription_id uuid, online_status text, renews boolean, class_names text[]
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.plan_name, m.kind, m.weekly_limit, m.credits, m.price_cents, m.starts_on,
    m.ends_on, m.paid, n.today between m.starts_on and m.ends_on,
    (select count(*)::int
     from public.bookings b
     join public.memberships bm on bm.id = b.membership_id
     join public.class_sessions s on s.id = b.session_id
     where b.profile_id = m.profile_id and b.status <> 'cancelled'
       and not (b.status = 'waitlisted' and s.starts_at <= now())
       and case when m.credits is not null then bm.id = m.id
         else bm.kind = 'monthly' and (p.class_type_ids is null or s.class_type_id = any (p.class_type_ids))
           and date_trunc('week', s.starts_at at time zone n.tz) = date_trunc('week', n.today::timestamp) end),
    m.paid_with, m.subscription_id, o.status,
    not m.paid and o.status is null and coalesce(private.is_live(s.status), false),
    case when p.class_type_ids is not null then
      array(select c.name from public.class_types c where c.id = any (p.class_type_ids) order by c.name) end
  from public.memberships m
  join public.plans p on p.id = m.plan_id
  cross join lateral (select private.tz(private.gym_of_profile(p_profile)) as tz) z
  cross join lateral (select z.tz, (now() at time zone z.tz)::date as today) n
  left join public.subscriptions s on s.id = m.subscription_id
  left join lateral (select y.status from public.payments y where y.membership_id = m.id
    order by y.created_at desc limit 1) o on true
  where m.profile_id = p_profile
    and (p_profile in (select private.my_profiles())
      or private.has_role(private.gym_of_profile(p_profile), 'admin'))
  order by m.ends_on desc, m.created_at desc;
$$;

create or replace function public.assign_membership(
  p_profile uuid, p_plan uuid, p_starts_on date, p_paid boolean, p_paid_with text default null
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
    price_cents, starts_on, ends_on, paid, paid_with)
  values (p_profile, v_plan.id, v_plan.name, v_plan.kind, v_plan.weekly_limit, v_plan.credits,
    v_plan.price_cents, p_starts_on,
    case when v_plan.kind = 'pack' then p_starts_on + v_plan.valid_days - 1
      when v_plan.calendar_month then (date_trunc('month', p_starts_on::timestamp) + interval '1 month')::date - 1
      else (p_starts_on + interval '1 month')::date - 1 end,
    p_paid, p_paid_with)
  returning id into v_id;
  return v_id;
end;
$$;

-- Igual que antes, pero también se conservan las clases que quedan de una mensualidad.
create or replace function private.claim_import(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_import public.member_imports;
  v_plan public.plans;
  v_today date;
begin
  select * into v_profile from public.profiles where id = p_profile for update;
  if not found or v_profile.status = 'blocked' then return; end if;
  if v_profile.status <> 'active' and not private.owns_email(v_profile.user_id) then return; end if;
  delete from public.member_imports i using auth.users u
  where u.id = v_profile.user_id and u.email_confirmed_at is not null
    and i.gym_id = v_profile.gym_id and i.email = lower(u.email)
  returning i.* into v_import;
  if not found then return; end if;

  update public.profiles set status = 'active', phone = coalesce(phone, v_import.phone) where id = p_profile;

  v_today := (now() at time zone private.tz(v_profile.gym_id))::date;
  select * into v_plan from public.plans where id = v_import.plan_id;
  -- Si ya tiene una tarifa en marcha, manda la que le puso el gimnasio.
  if not found or v_import.ends_on < v_today or (v_plan.kind = 'pack' and v_import.credits = 0)
      or exists (select 1 from public.memberships where profile_id = p_profile and ends_on >= v_today) then
    return;
  end if;
  insert into public.memberships (profile_id, plan_id, plan_name, kind, weekly_limit, credits,
    price_cents, starts_on, ends_on, paid)
  values (p_profile, v_plan.id, v_plan.name, v_plan.kind, v_plan.weekly_limit,
    case when v_plan.credits is not null then coalesce(v_import.credits, v_plan.credits) end,
    v_plan.price_cents, v_today, v_import.ends_on, v_import.paid);
end;
$$;

revoke all on function private.check_plan_class_types(), private.fill_monthly_credits() from public;
revoke all on function public.get_memberships(uuid) from public, anon;
grant execute on function public.get_memberships(uuid) to authenticated;
