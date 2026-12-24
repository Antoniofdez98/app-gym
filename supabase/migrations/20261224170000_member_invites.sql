-- Invitar a una persona concreta como socia.
--
--   * La administración escribe un correo y recibe un enlace de un solo uso. Quien lo abre y entra
--     con ese correo queda dentro, sin que nadie la acepte. El enlace del gimnasio sigue igual.
--   * Puede llevar una tarifa, que empieza el día que entra: así reserva desde el primer momento.
--   * Va aparte de `gym_invites`, que es de quien lleva la plataforma: ella no ve a quién se invita aquí.
--   * No se le dice al gimnasio si alguien tiene cuenta en otro.

create table public.member_invites (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%' and char_length(email) <= 254),
  -- Solo la huella del enlace, que no se puede volver a consultar.
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  -- Cuenta que se creó desde el enlace y aún no ha confirmado el correo.
  accepted_by uuid references auth.users (id) on delete set null,
  plan_id uuid,
  unique (gym_id, email),
  foreign key (gym_id, plan_id) references public.plans (gym_id, id) on delete set null (plan_id)
);
create index on public.member_invites (accepted_by);

-- Devuelve el final del enlace. Repetirla con el mismo correo crea otro y anula el anterior.
create function public.invite_member(p_gym uuid, p_email text, p_plan uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_email text := lower(trim(p_email));
begin
  if not private.has_role(p_gym, 'admin') then raise exception 'not_allowed'; end if;
  -- También si está por aceptar o bloqueada: eso se decide en su ficha.
  if exists (select 1 from public.profiles where gym_id = p_gym and lower(email) = v_email) then
    raise exception 'already_in_gym';
  end if;
  if p_plan is not null and not exists (select 1 from public.plans where id = p_plan and gym_id = p_gym and active) then
    raise exception 'plan_not_found';
  end if;
  insert into public.member_invites (gym_id, email, token_hash, plan_id)
  values (p_gym, v_email, private.hash(v_token), p_plan)
  on conflict (gym_id, email) do update set token_hash = excluded.token_hash, plan_id = excluded.plan_id,
    expires_at = excluded.expires_at, created_at = excluded.created_at, accepted_by = null;
  return v_token;
end;
$$;

-- Quien pidió el alta por su cuenta después de que la invitaran también entra. Un bloqueo se respeta.
create function private.admit_member(p_user uuid, p_gym uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.create_profile(p_user, p_gym, 'athlete', 'active');
  update public.profiles set status = 'active' where user_id = p_user and gym_id = p_gym and status = 'pending';
  -- Si está bloqueada, la invitación se gasta igual.
  delete from public.member_invites i using auth.users u
  where u.id = p_user and i.gym_id = p_gym and i.email = lower(u.email);
end;
$$;

-- La invitación se gasta en cuanto la persona está dentro, sea por el enlace o porque la aceptaron, y
-- es entonces cuando se le pone la tarifa. Queda por pagar, salvo que sea gratis.
-- Los disparadores van por orden alfabético: este va antes de `profiles_use_import`, así que la tarifa
-- de la invitación manda sobre la importada.
create function private.spend_member_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.member_invites;
  v_plan public.plans;
  v_today date := (now() at time zone private.tz(new.gym_id))::date;
begin
  delete from public.member_invites where gym_id = new.gym_id and email = lower(new.email) returning * into v_invite;
  if v_invite.expires_at > now() then
    select * into v_plan from public.plans where id = v_invite.plan_id and active;
    if found and not exists (select 1 from public.memberships where profile_id = new.id and ends_on >= v_today) then
      perform private.add_membership(new.id, v_plan.id, v_today, v_plan.price_cents = 0, null);
    end if;
  end if;
  return null;
end;
$$;
create trigger profiles_spend_invite after insert or update of status on public.profiles
  for each row when (new.status = 'active') execute function private.spend_member_invite();

-- Igual que antes, y también con las invitaciones de socios.
create or replace function private.handle_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid;
begin
  if tg_op = 'INSERT' then
    select id into v_gym from public.gyms
    where active and code = lower(trim(new.raw_user_meta_data ->> 'gym_code'));
    if found then perform private.create_profile(new.id, v_gym, 'athlete', 'pending'); end if;
    update public.gym_invites set accepted_by = new.id
    where token_hash = private.hash(new.raw_user_meta_data ->> 'invite')
      and email = lower(new.email) and expires_at > now();
    update public.member_invites set accepted_by = new.id
    where token_hash = private.hash(new.raw_user_meta_data ->> 'invite')
      and email = lower(new.email) and expires_at > now();
  else
    update public.profiles set email = coalesce(new.email, '') where user_id = new.id;
  end if;
  if new.email_confirmed_at is not null then
    for v_gym in
      delete from public.gym_invites
      where accepted_by = new.id and email = lower(new.email) and expires_at > now()
      returning gym_id
    loop
      perform private.make_admin(new.id, v_gym);
    end loop;
    for v_gym in
      select gym_id from public.member_invites
      where accepted_by = new.id and email = lower(new.email) and expires_at > now()
    loop
      perform private.admit_member(new.id, v_gym);
    end loop;
  end if;
  return null;
end;
$$;

-- Lo que se enseña al abrir el enlace, ahora con el papel que tendrá.
drop function public.get_invite(text);
create function public.get_invite(p_token text) returns table (gym_name text, email text, role public.member_role)
language sql stable security definer set search_path = '' as $$
  select g.name, i.email, 'admin'::public.member_role
  from public.gym_invites i join public.gyms g on g.id = i.gym_id
  where i.token_hash = private.hash(p_token) and i.expires_at > now()
  union all
  select g.name, i.email, 'athlete'::public.member_role
  from public.member_invites i join public.gyms g on g.id = i.gym_id
  where i.token_hash = private.hash(p_token) and i.expires_at > now() and g.active;
$$;

-- Con una cuenta que ya existía. Para administrar se exige haber entrado con contraseña. A un socio
-- le vale también haber demostrado antes que el correo es suyo (`claim_email`): su sesión puede
-- venir de aquel enlace, sin contraseña.
create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid;
  v_invited text;
  v_admin boolean := true;
  v_email text;
begin
  if auth.uid() is null or not private.session_alive() then raise exception 'not_allowed'; end if;
  select gym_id, email into v_gym, v_invited from public.gym_invites
  where token_hash = private.hash(p_token) and expires_at > now() for update;
  if not found then
    v_admin := false;
    select i.gym_id, i.email into v_gym, v_invited
    from public.member_invites i join public.gyms g on g.id = i.gym_id
    where i.token_hash = private.hash(p_token) and i.expires_at > now() and g.active for update of i;
    if not found then raise exception 'invite_not_found'; end if;
  end if;
  select lower(email) into v_email from auth.users
  where id = auth.uid() and email_confirmed_at is not null;
  if v_email is distinct from v_invited then raise exception 'invite_other_email'; end if;
  if not coalesce(auth.jwt() -> 'amr' @> '[{"method": "password"}]', false)
      and (v_admin or not private.owns_email(auth.uid())) then
    raise exception 'password_needed';
  end if;
  if v_admin then
    delete from public.gym_invites where gym_id = v_gym and email = v_invited;
    perform private.make_admin(auth.uid(), v_gym);
  else
    perform private.admit_member(auth.uid(), v_gym);
  end if;
  return v_gym;
end;
$$;

-- Las caducadas se quedan un mes a la vista, para poder mandar otro enlace.
select cron.schedule('clean-member-invites', '40 3 * * *',
  $$delete from public.member_invites where expires_at < now() - interval '30 days'$$);

revoke all on public.member_invites from anon, authenticated;
alter table public.member_invites enable row level security;
grant select (id, gym_id, email, plan_id, expires_at, created_at), delete on public.member_invites to authenticated;
create policy "leer" on public.member_invites for select to authenticated
  using (gym_id in (select private.my_gyms('admin')));
create policy "borrar" on public.member_invites for delete to authenticated
  using (gym_id in (select private.my_gyms('admin')));

revoke all on function private.admit_member(uuid, uuid), private.spend_member_invite() from public;
revoke all on function public.invite_member(uuid, text, uuid), public.get_invite(text) from public, anon, authenticated;
grant execute on function public.invite_member(uuid, text, uuid) to authenticated;
grant execute on function public.get_invite(text) to anon, authenticated;
