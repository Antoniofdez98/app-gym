-- Quién es de verdad el dueño de un correo, y que nadie pague dos veces.
--
--   * Lo importado solo se aplica solo a quien ha entrado con el enlace de un correo y ha elegido
--     después su contraseña. Tener el correo confirmado no basta: la cuenta la pudo crear otra
--     persona, y hay servidores donde no se pide confirmarlo. A los demás los acepta el gimnasio.
--   * De las páginas de pago de una persona solo queda abierta la última.

-- ---------------------------------------------------------------------------
-- Dueños de un correo
-- ---------------------------------------------------------------------------

create table private.email_owners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null
);

create function private.owns_email(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.email_owners o join auth.users u on u.id = o.user_id
    where o.user_id = p_user and o.email = lower(u.email) and u.email_confirmed_at is not null);
$$;

-- Igual que antes, salvo a quién: a quien el gimnasio ya ha aceptado o es el dueño del correo.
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
    case when v_plan.kind = 'pack' then coalesce(v_import.credits, v_plan.credits) end,
    v_plan.price_cents, v_today, v_import.ends_on, v_import.paid);
end;
$$;

-- Confirmar el correo ya no aplica nada por sí solo: lo hace `claim_email`.
drop trigger on_auth_user_import on auth.users;
create or replace function private.claim_import_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.claim_import(new.id);
  return null;
end;
$$;

-- La app la llama cuando alguien ha entrado con el enlace de un correo y ha elegido su contraseña.
-- Una sesión abierta con contraseña no vale: no demuestra que el correo sea suyo.
create function public.claim_email() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_profile uuid;
begin
  if auth.uid() is null or not private.session_alive()
      or not coalesce(auth.jwt() -> 'amr' @> '[{"method": "otp"}]', false) then
    raise exception 'not_allowed';
  end if;
  insert into private.email_owners (user_id, email)
  select id, lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null
  on conflict (user_id) do update set email = excluded.email;
  for v_profile in select id from public.profiles where user_id = auth.uid() and status = 'pending' order by id loop
    perform private.claim_import(v_profile);
  end loop;
end;
$$;

-- No se anuncia a quien va a entrar solo: el dueño del correo, o quien aún tiene que confirmarlo.
create or replace function private.notify_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_gym text;
begin
  select name into v_gym from public.gyms where id = new.gym_id;
  if new.status = 'pending' then
    if exists (select 1 from public.member_imports where gym_id = new.gym_id and email = lower(new.email))
        and (private.owns_email(new.user_id)
          or exists (select 1 from auth.users where id = new.user_id and email_confirmed_at is null)) then
      return null;
    end if;
    perform private.notify(id, 'requests', 'Nueva alta por aceptar',
      new.full_name || ' quiere unirse a ' || v_gym || '.', '/manage/member/' || new.id, now() + interval '3 days')
    from public.profiles where gym_id = new.gym_id and role = 'admin' and status = 'active';
  elsif tg_op = 'UPDATE' then
    perform private.notify(new.id, 'accepted', 'Ya estás dentro de ' || v_gym,
      'Han aceptado tu alta. Ya puedes ver las clases.', '/', now() + interval '3 days');
  end if;
  return null;
end;
$$;

delete from public.member_imports where not isfinite(ends_on);
alter table public.member_imports add constraint member_imports_ends_on_finite check (isfinite(ends_on));

-- ---------------------------------------------------------------------------
-- Páginas de pago
-- ---------------------------------------------------------------------------

-- Devuelve la página que sustituye, para cerrarla. Así, si se piden dos a la vez, queda una.
drop function public.stripe_save_customer(uuid, text, text);
create function public.stripe_save_customer(p_profile uuid, p_customer text, p_session text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_previous text;
begin
  perform pg_advisory_xact_lock(hashtextextended('payment_customers' || p_profile, 0));
  select stripe_session into v_previous from public.payment_customers where profile_id = p_profile;
  insert into public.payment_customers values (p_profile, p_customer, p_session)
  on conflict (profile_id) do update
    set stripe_customer = excluded.stripe_customer, stripe_session = excluded.stripe_session;
  return v_previous;
end;
$$;

-- `p_renew`: para volver a renovar una cuota cancelada. No, si ya hay otra que la sustituye.
drop function public.subscription_ref(uuid);
create function public.subscription_ref(p_subscription uuid, p_renew boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ref jsonb;
begin
  select jsonb_build_object('account', a.stripe_account, 'portal', a.stripe_portal, 'customer', c.stripe_customer,
      'subscription', s.stripe_subscription, 'status', s.status, 'gym', s.gym_id, 'session', c.stripe_session,
      'own', s.profile_id in (select private.my_profiles()))
    into v_ref
  from public.subscriptions s
  join public.gym_payment_accounts a on a.gym_id = s.gym_id
  left join public.payment_customers c on c.profile_id = s.profile_id
  where s.id = p_subscription and private.is_live(s.status)
    and (s.profile_id in (select private.my_profiles()) or private.has_role(s.gym_id, 'admin'));
  if v_ref is null then raise exception 'subscription_not_found'; end if;
  if p_renew and exists (select 1 from public.subscriptions s
      join public.subscriptions o on o.profile_id = s.profile_id and o.id <> s.id
      where s.id = p_subscription and private.is_live(o.status) and not o.ending) then
    raise exception 'other_subscription';
  end if;
  return v_ref;
end;
$$;

-- La página de pago que pueda tener abierta el dueño de una tarifa, para la administración.
create function public.membership_checkout(p_membership uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_profile uuid := (select profile_id from public.memberships where id = p_membership);
begin
  if v_profile is null or not private.has_role(private.gym_of_profile(v_profile), 'admin') then
    raise exception 'not_allowed';
  end if;
  return (select jsonb_build_object('account', a.stripe_account, 'session', c.stripe_session)
    from public.payment_customers c
    join public.gym_payment_accounts a on a.gym_id = private.gym_of_profile(v_profile)
    where c.profile_id = v_profile and c.stripe_session is not null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on private.email_owners from public, anon, authenticated;
revoke all on function private.owns_email(uuid) from public;
revoke all on function public.claim_email(), public.subscription_ref(uuid, boolean), public.membership_checkout(uuid),
  public.stripe_save_customer(uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_email(), public.subscription_ref(uuid, boolean), public.membership_checkout(uuid)
  to authenticated;
grant execute on function public.stripe_save_customer(uuid, text, text) to service_role;
