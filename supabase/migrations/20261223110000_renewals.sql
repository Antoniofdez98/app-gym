-- Renovar de una vez las mensualidades que acaban.
--
--   * Sale quien tiene su última mensualidad a punto de acabar (10 días) o acabada hace poco (31 días).
--   * No sale quien paga una cuota automática, ni quien ya tiene la siguiente. Tampoco si la última empieza
--     hoy o después, aunque acabe pronto (las de mes natural): así, repetirlo no duplica.
--   * Se renueva con las condiciones de hoy de la tarifa, y queda pendiente de pago hasta que se anote.

-- Contrata una tarifa sin comprobar permisos.
create function private.add_membership(p_profile uuid, p_plan uuid, p_starts_on date, p_paid boolean, p_paid_with text)
returns uuid
language sql security definer set search_path = '' as $$
  insert into public.memberships (profile_id, plan_id, plan_name, kind, weekly_limit, credits,
    price_cents, starts_on, ends_on, paid, paid_with)
  select p_profile, id, name, kind, weekly_limit, credits, price_cents, p_starts_on,
    case when kind = 'pack' then p_starts_on + valid_days - 1
      when calendar_month then (date_trunc('month', p_starts_on::timestamp) + interval '1 month')::date - 1
      else (p_starts_on + interval '1 month')::date - 1 end,
    p_paid, p_paid_with
  from public.plans where id = p_plan
  returning id;
$$;

create or replace function public.assign_membership(
  p_profile uuid, p_plan uuid, p_starts_on date, p_paid boolean, p_paid_with text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_profile(p_profile);
begin
  if v_gym is null or not private.has_role(v_gym, 'admin') then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.plans where id = p_plan and gym_id = v_gym and active) then
    raise exception 'plan_not_found';
  end if;
  return private.add_membership(p_profile, p_plan, p_starts_on, p_paid, p_paid_with);
end;
$$;

create function private.renewals(p_gym uuid) returns table (
  profile_id uuid, full_name text, plan_id uuid, plan_name text, price_cents int, ended_on date, starts_on date, unpaid boolean
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, t.id, t.name, t.price_cents, m.ends_on, greatest(m.ends_on + 1, g.today),
    not m.paid
  from (select id, (now() at time zone timezone)::date as today from public.gyms where id = p_gym) g
  join public.profiles p on p.gym_id = g.id and p.status = 'active'
  join lateral (
    select c.plan_id, c.starts_on, c.ends_on, c.paid from public.memberships c
    where c.profile_id = p.id and c.kind = 'monthly' order by c.ends_on desc, c.created_at desc limit 1
  ) m on m.ends_on between g.today - 31 and g.today + 10 and m.starts_on < g.today
  join public.plans t on t.id = m.plan_id and t.active
  where not exists (select 1 from public.subscriptions s where s.profile_id = p.id and private.is_live(s.status))
  order by lower(p.full_name), p.id;
$$;

create function public.get_renewals(p_gym uuid) returns table (
  profile_id uuid, full_name text, plan_id uuid, plan_name text, price_cents int, ended_on date, starts_on date, unpaid boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.has_role(p_gym, 'admin') then return query select * from private.renewals(p_gym); end if;
end;
$$;

-- Devuelve cuántas ha renovado. Quien ya no esté en la lista se pasa por alto.
create function public.renew_memberships(p_gym uuid, p_profiles uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role(p_gym, 'admin') then raise exception 'not_allowed'; end if;
  -- De una en una: dos personas a la vez no renuevan dos veces a nadie.
  perform 1 from public.gyms where id = p_gym for no key update;
  return (select count(private.add_membership(r.profile_id, r.plan_id, r.starts_on, false, null))::int
    from private.renewals(p_gym) r where r.profile_id = any (p_profiles));
end;
$$;

revoke all on function private.add_membership(uuid, uuid, date, boolean, text), private.renewals(uuid) from public;
revoke all on function public.get_renewals(uuid), public.renew_memberships(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.get_renewals(uuid), public.renew_memberships(uuid, uuid[]) to authenticated;
