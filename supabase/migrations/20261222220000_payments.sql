-- Cobros online con Stripe.
--
--   * Cada gimnasio tiene su propia cuenta de Stripe y cobra en ella. Aquí no se guardan tarjetas
--     ni cuentas bancarias, solo los identificadores de Stripe.
--   * La app no escribe en estas tablas. Lo hacen las Edge Functions con las funciones `stripe_*`,
--     siempre con datos que acaban de leer de Stripe; repetir una llamada no cambia nada.
--   * El gimnasio se deduce de la cuenta de Stripe, nunca de los metadatos: quien administra un
--     gimnasio puede cambiarlos desde su panel.
--   * Una suscripción tiene creada por adelantado la tarifa del mes siguiente, sin pagar, para que
--     se pueda reservar más allá de la renovación. Si no se llega a cobrar, se retira.
--   * Orden de bloqueo: suscripción o pago, después la clase, después la tarifa.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

-- La cambia solo Stripe: indica si la cuenta ya puede cobrar.
alter table public.gyms add column online_payments boolean not null default false;

-- Las tarifas que se pueden contratar desde la app. Las demás solo las asigna el gimnasio.
alter table public.plans add column online boolean not null default false;
grant update (online) on public.plans to authenticated;
grant insert (online) on public.plans to authenticated;
create policy "contratar" on public.plans for select to authenticated
  using (online and active and gym_id in (select private.my_gyms()));

create table public.gym_payment_accounts (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  stripe_account text not null unique,
  -- Configuración de la página donde cada socio cambia su tarjeta.
  stripe_portal text
);

create table public.payment_customers (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_customer text not null,
  -- Última página de pago abierta: se cierra al abrir otra, para no contratar dos veces.
  stripe_session text
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id),
  profile_id uuid not null,
  plan_id uuid not null references public.plans (id),
  -- Condiciones con las que se contrató.
  plan_name text not null,
  weekly_limit int,
  price_cents int not null,
  -- El estado de Stripe, o «disconnected» si el gimnasio desconectó su cuenta.
  status text not null,
  -- No se renovará más.
  ending boolean not null default false,
  renews_on date not null,
  stripe_subscription text not null unique,
  created_at timestamptz not null default now(),
  foreign key (gym_id, profile_id) references public.profiles (gym_id, id) on delete cascade
);
create index on public.subscriptions (gym_id, profile_id);

alter table public.memberships
  add column subscription_id uuid references public.subscriptions (id) on delete set null,
  add column paid_with text check (paid_with in ('cash', 'terminal', 'transfer', 'online'));
create unique index on public.memberships (subscription_id, starts_on);
grant update (paid_with) on public.memberships to authenticated;

-- Al borrar la cuenta de un socio, el cobro se queda sin su nombre.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id),
  profile_id uuid,
  membership_id uuid references public.memberships (id) on delete set null,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  plan_name text not null,
  amount_cents int not null check (amount_cents >= 0),
  refunded_cents int not null default 0,
  status text not null check (status in ('processing', 'paid', 'failed', 'refunded', 'disputed')),
  method text,
  stripe_invoice text unique,
  stripe_intent text unique,
  created_at timestamptz not null default now(),
  foreign key (gym_id, profile_id) references public.profiles (gym_id, id) on delete set null (profile_id)
);
create index on public.payments (gym_id, created_at desc);
create index on public.payments (profile_id);
create index on public.payments (membership_id);
create index on public.payments (subscription_id);

-- ---------------------------------------------------------------------------
-- Funciones internas
-- ---------------------------------------------------------------------------

create function private.is_live(p_status text) returns boolean
language sql immutable set search_path = '' as $$
  select p_status in ('active', 'trialing', 'past_due');
$$;

-- Lo que el gimnasio tiene que reclamar. No cuenta lo que se está cobrando, lo que se cobrará solo
-- ni lo que se devolvió.
create function private.is_owed(p_membership public.memberships) returns boolean
language sql stable security definer set search_path = '' as $$
  select not p_membership.paid
    and not exists (select 1 from public.payments
      where membership_id = p_membership.id and status in ('processing', 'refunded'))
    and not exists (select 1 from public.subscriptions s
      where s.id = p_membership.subscription_id and private.is_live(s.status)
        and not exists (select 1 from public.payments where membership_id = p_membership.id));
$$;

-- Retira una tarifa que no se ha cobrado: libera sus próximas reservas y la acaba, o la borra si
-- no se llegó a usar.
create function private.withdraw_membership(p_membership uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_session uuid;
  v_starts date;
  v_today date;
begin
  for v_session in
    select s.id from public.class_sessions s
    where s.starts_at > now() and exists (select 1 from public.bookings b
      where b.session_id = s.id and b.membership_id = p_membership and b.status in ('booked', 'waitlisted'))
    order by s.id for update
  loop
    update public.bookings set status = 'cancelled'
    where session_id = v_session and membership_id = p_membership and status in ('booked', 'waitlisted');
    perform private.promote(v_session);
  end loop;

  select m.starts_on, (now() at time zone private.tz(private.gym_of_profile(m.profile_id)))::date
    into v_starts, v_today from public.memberships m where m.id = p_membership for update;
  if v_starts > v_today or not exists (select 1 from public.bookings
      where membership_id = p_membership and status <> 'cancelled') then
    delete from public.bookings where membership_id = p_membership;
    delete from public.memberships where id = p_membership;
  else
    update public.memberships set ends_on = least(ends_on, greatest(starts_on, v_today - 1)) where id = p_membership;
  end if;
end;
$$;

-- Deja las tarifas de una suscripción como corresponde a su estado.
create function private.settle_subscription(p_subscription uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sub public.subscriptions;
  v_today date;
  v_membership uuid;
begin
  select * into v_sub from public.subscriptions where id = p_subscription;
  v_today := (now() at time zone private.tz(v_sub.gym_id))::date;

  if v_sub.status in ('active', 'trialing') and not v_sub.ending then
    insert into public.memberships (profile_id, plan_id, plan_name, kind, weekly_limit, price_cents,
      starts_on, ends_on, subscription_id)
    values (v_sub.profile_id, v_sub.plan_id, v_sub.plan_name, 'monthly', v_sub.weekly_limit, v_sub.price_cents,
      v_sub.renews_on, (v_sub.renews_on + interval '1 month')::date - 1, v_sub.id)
    on conflict (subscription_id, starts_on) do nothing;
    return;
  end if;

  for v_membership in
    select m.id from public.memberships m
    where m.subscription_id = v_sub.id and not m.paid and m.ends_on >= v_today
      and not exists (select 1 from public.payments where membership_id = m.id and status in ('processing', 'paid'))
      -- Mientras Stripe reintenta el cobro, o hasta que acabe, solo sobra la del mes siguiente.
      and (not private.is_live(v_sub.status) or m.starts_on >= v_sub.renews_on)
  loop
    perform private.withdraw_membership(v_membership);
  end loop;
end;
$$;

create function private.gym_of_account(p_account text) returns uuid
language sql stable security definer set search_path = '' as $$
  select gym_id from public.gym_payment_accounts where stripe_account = p_account;
$$;

create function private.normalize_paid_with() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not new.paid then new.paid_with := null; end if;
  return new;
end;
$$;
create trigger memberships_paid_with before insert or update of paid, paid_with on public.memberships
  for each row execute function private.normalize_paid_with();

-- ---------------------------------------------------------------------------
-- Para las Edge Functions, con la sesión de quien las llama
-- ---------------------------------------------------------------------------

-- La cuenta de Stripe del gimnasio, null si aún no tiene, y los datos para crearla.
create function public.payment_account(p_gym uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role(p_gym, 'admin') then raise exception 'not_allowed'; end if;
  return (select jsonb_build_object('account', a.stripe_account, 'name', g.name, 'email', p.email)
    from public.gyms g
    join public.profiles p on p.gym_id = g.id and p.user_id = auth.uid()
    left join public.gym_payment_accounts a on a.gym_id = g.id
    where g.id = p_gym);
end;
$$;

-- Comprueba que se puede pagar y devuelve qué se cobra: una tarifa nueva, o una que el gimnasio ya
-- asignó y está sin pagar. `starts_at`: cuándo se hace el primer cobro de una mensualidad, si no es ya.
create function public.checkout_info(p_plan uuid default null, p_membership uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_gym public.gyms;
  v_plan public.plans;
  v_membership public.memberships;
  v_today date;
  v_start date;
begin
  if p_membership is not null then
    select * into v_membership from public.memberships
    where id = p_membership and profile_id in (select private.my_profiles());
    if not found then raise exception 'not_allowed'; end if;
    if v_membership.subscription_id is not null or not private.is_owed(v_membership) then
      raise exception 'already_paid';
    end if;
    select * into v_profile from public.profiles where id = v_membership.profile_id;
  else
    select * into v_plan from public.plans where id = p_plan and active and online;
    if not found then raise exception 'plan_not_found'; end if;
    select * into v_profile from public.profiles
    where gym_id = v_plan.gym_id and id in (select private.my_profiles());
    if not found then raise exception 'not_allowed'; end if;
  end if;

  select * into v_gym from public.gyms where id = v_profile.gym_id;
  if not v_gym.online_payments then raise exception 'payments_unavailable'; end if;

  if v_plan.kind = 'monthly' then
    if exists (select 1 from public.subscriptions where profile_id = v_profile.id and private.is_live(status)
        and not ending) then
      raise exception 'already_subscribed';
    end if;
    v_today := (now() at time zone v_gym.timezone)::date;
    -- Si ya tiene una mensualidad, la suscripción empieza cuando acabe.
    select max(ends_on) + 1 into v_start from public.memberships
    where profile_id = v_profile.id and kind = 'monthly' and ends_on >= v_today;
    -- Stripe no admite dejar el primer cobro para más allá de un mes.
    if v_start::timestamp at time zone v_gym.timezone > now() + interval '1 month' - interval '1 hour' then
      raise exception 'already_covered';
    end if;
  end if;

  return jsonb_build_object(
    'account', (select stripe_account from public.gym_payment_accounts where gym_id = v_gym.id),
    'customer', (select stripe_customer from public.payment_customers where profile_id = v_profile.id),
    'session', (select stripe_session from public.payment_customers where profile_id = v_profile.id),
    'profile', v_profile.id, 'name', v_profile.full_name, 'email', v_profile.email,
    'plan', coalesce(v_plan.id, v_membership.plan_id), 'membership', v_membership.id,
    'plan_name', coalesce(v_plan.name, v_membership.plan_name),
    'monthly', coalesce(v_plan.kind = 'monthly', false),
    'price_cents', coalesce(v_plan.price_cents, v_membership.price_cents),
    'starts_at', extract(epoch from v_start::timestamp at time zone v_gym.timezone)::bigint);
end;
$$;

-- Los identificadores de una suscripción, para su dueño o la administración.
create function public.subscription_ref(p_subscription uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ref jsonb;
begin
  select jsonb_build_object('account', a.stripe_account, 'portal', a.stripe_portal, 'customer', c.stripe_customer,
      'subscription', s.stripe_subscription, 'status', s.status, 'gym', s.gym_id,
      'own', s.profile_id in (select private.my_profiles()))
    into v_ref
  from public.subscriptions s
  join public.gym_payment_accounts a on a.gym_id = s.gym_id
  left join public.payment_customers c on c.profile_id = s.profile_id
  where s.id = p_subscription and private.is_live(s.status)
    and (s.profile_id in (select private.my_profiles()) or private.has_role(s.gym_id, 'admin'));
  if v_ref is null then raise exception 'subscription_not_found'; end if;
  return v_ref;
end;
$$;

-- Todo lo que hay que dejar de cobrar antes de borrar la cuenta, también donde esté bloqueada.
create function public.my_live_subscriptions() returns table (account text, subscription text)
language sql stable security definer set search_path = '' as $$
  select a.stripe_account, s.stripe_subscription
  from public.subscriptions s
  join public.profiles p on p.id = s.profile_id
  join public.gym_payment_accounts a on a.gym_id = s.gym_id
  where p.user_id = auth.uid() and private.session_alive() and private.is_live(s.status);
$$;

-- ---------------------------------------------------------------------------
-- Para las Edge Functions, con la clave secreta
-- ---------------------------------------------------------------------------

-- Devuelve la cuenta que queda: si dos personas la crean a la vez, vale la primera.
create function public.stripe_save_account(p_gym uuid, p_account text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.gym_payment_accounts (gym_id, stripe_account) values (p_gym, p_account)
  on conflict (gym_id) do nothing;
  return (select stripe_account from public.gym_payment_accounts where gym_id = p_gym);
end;
$$;

create function public.stripe_save_portal(p_account text, p_portal text) returns void
language sql security definer set search_path = '' as $$
  update public.gym_payment_accounts set stripe_portal = p_portal where stripe_account = p_account;
$$;

create function public.stripe_set_ready(p_account text, p_ready boolean) returns void
language sql security definer set search_path = '' as $$
  update public.gyms set online_payments = p_ready where id = private.gym_of_account(p_account);
$$;

-- El gimnasio ha desconectado su cuenta: desde aquí ya no se sabe si cobra.
create function public.stripe_disconnect(p_account text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_account(p_account);
  v_sub uuid;
begin
  update public.gyms set online_payments = false where id = v_gym;
  for v_sub in
    update public.subscriptions set status = 'disconnected' where gym_id = v_gym and private.is_live(status) returning id
  loop
    perform private.settle_subscription(v_sub);
  end loop;
  delete from public.payment_customers where private.gym_of_profile(profile_id) = v_gym;
  delete from public.gym_payment_accounts where gym_id = v_gym;
end;
$$;

create function public.stripe_save_customer(p_profile uuid, p_customer text, p_session text) returns void
language sql security definer set search_path = '' as $$
  insert into public.payment_customers values (p_profile, p_customer, p_session)
  on conflict (profile_id) do update
    set stripe_customer = excluded.stripe_customer, stripe_session = excluded.stripe_session;
$$;

create function public.stripe_sync_subscription(
  p_account text, p_subscription text, p_profile uuid, p_plan uuid, p_status text, p_ending boolean,
  p_period_end bigint, p_price int
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_account(p_account);
  v_renews date := (to_timestamp(p_period_end) at time zone private.tz(v_gym))::date;
  v_id uuid;
begin
  insert into public.subscriptions (gym_id, profile_id, plan_id, plan_name, weekly_limit, price_cents,
    status, ending, renews_on, stripe_subscription)
  select v_gym, p.id, t.id, t.name, t.weekly_limit, p_price, p_status, p_ending, v_renews, p_subscription
  from public.profiles p join public.plans t on t.gym_id = p.gym_id and t.id = p_plan and t.kind = 'monthly'
  where p.id = p_profile and p.gym_id = v_gym
  on conflict (stripe_subscription) do nothing;

  -- Una cancelada no vuelve atrás, aunque llegue tarde un aviso anterior.
  update public.subscriptions set
    status = case when status = 'canceled' then status else p_status end,
    ending = p_ending, renews_on = v_renews
  where stripe_subscription = p_subscription and gym_id = v_gym returning id into v_id;
  if v_id is not null then perform private.settle_subscription(v_id); end if;
end;
$$;

-- Si se debe hacer el cobro del mes: la persona sigue de alta y el gimnasio, abierto.
create function public.stripe_can_renew(p_account text, p_subscription text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s
    join public.profiles p on p.id = s.profile_id and p.status = 'active'
    join public.gyms g on g.id = s.gym_id and g.active
    where s.stripe_subscription = p_subscription and s.gym_id = private.gym_of_account(p_account));
$$;

-- El cobro de un mes. `p_status`: draft (aún no se ha intentado), processing, paid o failed.
create function public.stripe_sync_invoice(
  p_account text, p_subscription text, p_invoice text, p_intent text, p_status text, p_first boolean,
  p_amount int, p_method text, p_from bigint, p_to bigint
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sub public.subscriptions;
  v_payment public.payments;
  v_membership uuid;
  v_tz text;
  v_starts date;
  v_ends date;
begin
  select * into v_sub from public.subscriptions
  where stripe_subscription = p_subscription and gym_id = private.gym_of_account(p_account) for update;
  if not found then return; end if;
  select * into v_payment from public.payments where stripe_invoice = p_invoice;
  -- Quien no llega a pagar el primer mes no ha contratado nada.
  if v_payment.id is null and p_first and p_status in ('draft', 'failed') then return; end if;

  if v_payment.id is null then
    v_tz := private.tz(v_sub.gym_id);
    v_starts := (to_timestamp(p_from) at time zone v_tz)::date;
    v_ends := greatest((to_timestamp(p_to) at time zone v_tz)::date - 1, v_starts);
    insert into public.memberships (profile_id, plan_id, plan_name, kind, weekly_limit, price_cents,
      starts_on, ends_on, subscription_id)
    values (v_sub.profile_id, v_sub.plan_id, v_sub.plan_name, 'monthly', v_sub.weekly_limit, p_amount,
      v_starts, v_ends, v_sub.id)
    on conflict (subscription_id, starts_on) do update
      set ends_on = excluded.ends_on, price_cents = excluded.price_cents
    returning id into v_membership;
    if p_status = 'draft' then return; end if;
    insert into public.payments (gym_id, profile_id, membership_id, subscription_id, plan_name, amount_cents,
      status, method, stripe_invoice, stripe_intent)
    values (v_sub.gym_id, v_sub.profile_id, v_membership, v_sub.id, v_sub.plan_name, p_amount,
      p_status, p_method, p_invoice, p_intent);
  else
    v_membership := v_payment.membership_id;
    -- Lo cobrado solo cambia por una devolución, que llega por `stripe_sync_charge`.
    if p_status = 'draft' or v_payment.status in ('paid', 'refunded', 'disputed') then return; end if;
    update public.payments set status = p_status, method = coalesce(p_method, method),
      amount_cents = p_amount, stripe_intent = coalesce(p_intent, stripe_intent)
    where id = v_payment.id;
  end if;

  if p_status = 'paid' then
    update public.memberships set paid = true, paid_with = 'online' where id = v_membership;
  elsif p_status = 'failed' and v_payment.status is distinct from 'failed' then
    perform private.notify(v_sub.profile_id, 'payment', 'No se ha podido cobrar tu cuota',
      'Revisa la forma de pago en ' || (select name from public.gyms where id = v_sub.gym_id)
        || ' para no quedarte sin clases.', '/profile', now() + interval '3 days');
  end if;
  perform private.settle_subscription(v_sub.id);
end;
$$;

-- Un pago suelto: un bono, o una tarifa que el gimnasio había asignado sin cobrar.
create function public.stripe_sync_payment(
  p_account text, p_intent text, p_profile uuid, p_plan uuid, p_membership uuid, p_status text,
  p_amount int, p_method text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_account(p_account);
  v_payment public.payments;
  v_plan public.plans;
  v_membership uuid;
  v_name text;
  v_today date := (now() at time zone private.tz(v_gym))::date;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_intent, 0));
  select * into v_payment from public.payments where stripe_intent = p_intent;

  if v_payment.id is null then
    if p_status not in ('processing', 'paid')
      or not exists (select 1 from public.profiles where id = p_profile and gym_id = v_gym) then return; end if;
    if p_membership is not null then
      select id, plan_name into v_membership, v_name from public.memberships
      where id = p_membership and profile_id = p_profile;
    end if;
    -- También si el gimnasio borró entretanto la tarifa que se estaba pagando.
    if v_membership is null then
      select * into v_plan from public.plans where id = p_plan and gym_id = v_gym;
      if not found then return; end if;
      v_name := v_plan.name;
      insert into public.memberships (profile_id, plan_id, plan_name, kind, weekly_limit, credits, price_cents,
        starts_on, ends_on)
      values (p_profile, v_plan.id, v_plan.name, v_plan.kind, v_plan.weekly_limit, v_plan.credits, p_amount,
        v_today, case when v_plan.kind = 'monthly' then (v_today + interval '1 month')::date - 1
          else v_today + v_plan.valid_days - 1 end)
      returning id into v_membership;
    end if;
    insert into public.payments (gym_id, profile_id, membership_id, plan_name, amount_cents, status, method, stripe_intent)
    values (v_gym, p_profile, v_membership, v_name, p_amount, p_status, p_method, p_intent);
  else
    if v_payment.gym_id <> v_gym or v_payment.status in ('paid', 'refunded', 'disputed') then return; end if;
    v_membership := v_payment.membership_id;
    update public.payments set status = p_status, method = coalesce(p_method, method) where id = v_payment.id;
  end if;

  if p_status = 'paid' then
    update public.memberships set paid = true, paid_with = 'online' where id = v_membership;
  elsif p_status = 'failed' and v_payment.status is distinct from 'failed' then
    -- La domiciliación de un bono puede fallar días después. Si ya lo pagó de otra forma, se queda.
    if p_membership is null and exists (select 1 from public.memberships where id = v_membership and not paid) then
      perform private.withdraw_membership(v_membership);
    end if;
    perform private.notify(p_profile, 'payment', 'No se ha podido cobrar tu tarifa',
      'El banco ha rechazado el pago de «' || v_payment.plan_name || '».', '/profile', now() + interval '3 days');
  end if;
end;
$$;

-- Devoluciones: las que hace el gimnasio desde Stripe y las que pide el socio a su banco.
create function public.stripe_sync_charge(
  p_account text, p_intent text, p_refunded int, p_disputed boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_payment public.payments;
  v_status text;
begin
  select * into v_payment from public.payments
  where stripe_intent = p_intent and gym_id = private.gym_of_account(p_account) for update;
  if not found or v_payment.status not in ('paid', 'refunded', 'disputed') then return; end if;
  v_status := case when p_disputed then 'disputed'
    when p_refunded > 0 and p_refunded >= v_payment.amount_cents then 'refunded' else 'paid' end;
  update public.payments set refunded_cents = p_refunded, status = v_status where id = v_payment.id;
  if v_status <> v_payment.status then
    update public.memberships set paid = v_status = 'paid', paid_with = 'online' where id = v_payment.membership_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que ya había
-- ---------------------------------------------------------------------------

-- `online_status`: el último cobro por la app. `renews`: se cobrará sola cuando empiece.
drop function public.get_memberships(uuid);
create function public.get_memberships(p_profile uuid) returns table (
  id uuid, plan_name text, kind public.plan_kind, weekly_limit int, credits int, price_cents int,
  starts_on date, ends_on date, paid boolean, current boolean, used int,
  paid_with text, subscription_id uuid, online_status text, renews boolean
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
       and case when m.kind = 'pack' then bm.id = m.id
         else bm.kind = 'monthly' and date_trunc('week', s.starts_at at time zone n.tz)
           = date_trunc('week', n.today::timestamp) end),
    m.paid_with, m.subscription_id, o.status,
    not m.paid and o.status is null and coalesce(private.is_live(s.status), false)
  from public.memberships m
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

drop function public.assign_membership(uuid, uuid, date, boolean);
create function public.assign_membership(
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
    case when v_plan.kind = 'monthly' then (p_starts_on + interval '1 month')::date - 1
      else p_starts_on + v_plan.valid_days - 1 end,
    p_paid, p_paid_with)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.search_members(
  p_gym uuid, p_filter text default 'active', p_search text default '', p_offset int default 0
) returns table (
  id uuid, full_name text, email text, phone text, role public.member_role, status public.member_status,
  plan_name text, plan_ends_on date, unpaid boolean, total int
)
language sql stable security definer set search_path = '' as $$
  -- Una sola vez, y no por socio: con mil fichas se nota.
  with a as materialized (
    select private.has_role(p_gym, 'coach') as staff, private.has_role(p_gym, 'admin') as admin,
      (now() at time zone private.tz(p_gym))::date as today
  )
  select p.id, p.full_name, case when a.admin then p.email end, case when a.admin then p.phone end,
    p.role, p.status, case when a.admin then m.plan_name end, case when a.admin then m.ends_on end,
    a.admin and exists (select 1 from public.memberships u
      where u.profile_id = p.id and not u.paid and private.is_owed(u)),
    count(*) over ()::int
  from public.profiles p
  cross join a
  left join lateral (
    select c.plan_name, c.ends_on from public.memberships c
    where c.profile_id = p.id
      and a.today between c.starts_on and c.ends_on
    order by c.ends_on desc limit 1
  ) m on true
  where p.gym_id = p_gym and a.staff and (a.admin or p_filter = 'active')
    and case p_filter
      when 'none' then p.status = 'active' and p.role = 'athlete' and m.ends_on is null
      else p.status::text = p_filter end
    and (strpos(lower(p.full_name), lower(trim(p_search))) > 0
      or (a.admin and strpos(lower(p.email), lower(trim(p_search))) > 0))
  order by lower(p.full_name), p.id
  limit 50 offset greatest(p_offset, 0);
$$;

create or replace function public.get_pending_tasks(p_gym uuid) returns table (
  kind text, profile_id uuid, full_name text, ends_on date
)
language sql stable security definer set search_path = '' as $$
  with people as (
    select p.id, p.full_name, p.status, (now() at time zone private.tz(p_gym))::date as today
    from public.profiles p
    where p.gym_id = p_gym and p.status in ('pending', 'active') and private.has_role(p_gym, 'admin')
  )
  select 'request', id, full_name, null::date from people where status = 'pending'
  union all
  select 'unpaid', id, full_name, null from people
  where status = 'active' and exists (select 1 from public.memberships m
    where m.profile_id = people.id and not m.paid and private.is_owed(m))
  union all
  select 'ending', id, full_name, l.ends_on from people
  cross join lateral (select max(m.ends_on) as ends_on from public.memberships m where m.profile_id = people.id) l
  where status = 'active' and l.ends_on between today and today + 7
  order by 3, 2;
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
  -- Se cancelan antes en Stripe: sin la ficha, nadie podría pararlas desde la app.
  if exists (select 1 from public.my_live_subscriptions()) then raise exception 'subscription_active'; end if;
  for v_id in select id from public.profiles where user_id = auth.uid() loop
    perform private.release_future_bookings(v_id);
  end loop;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.gym_payment_accounts, public.payment_customers, public.subscriptions, public.payments
  from anon, authenticated;
alter table public.gym_payment_accounts enable row level security;  -- sin políticas: solo por funciones
alter table public.payment_customers enable row level security;     -- igual
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;

grant select (id, gym_id, profile_id, plan_name, price_cents, status, ending, renews_on)
  on public.subscriptions to authenticated;
create policy "leer" on public.subscriptions for select to authenticated
  using (profile_id in (select private.my_profiles()) or gym_id in (select private.my_gyms('admin')));
grant select (id, gym_id, profile_id, plan_name, amount_cents, refunded_cents, status, method, created_at)
  on public.payments to authenticated;
create policy "leer" on public.payments for select to authenticated
  using (profile_id in (select private.my_profiles()) or gym_id in (select private.my_gyms('admin')));

revoke all on function private.is_live(text), private.is_owed(public.memberships), private.withdraw_membership(uuid),
  private.settle_subscription(uuid), private.gym_of_account(text), private.normalize_paid_with() from public;
revoke all on function public.get_memberships(uuid), public.assign_membership(uuid, uuid, date, boolean, text),
  public.payment_account(uuid), public.checkout_info(uuid, uuid), public.subscription_ref(uuid),
  public.my_live_subscriptions() from public, anon, authenticated;
grant execute on function public.get_memberships(uuid), public.assign_membership(uuid, uuid, date, boolean, text),
  public.payment_account(uuid), public.checkout_info(uuid, uuid), public.subscription_ref(uuid),
  public.my_live_subscriptions() to authenticated;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc
    where pronamespace = 'public'::regnamespace and starts_with(proname, 'stripe_')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
