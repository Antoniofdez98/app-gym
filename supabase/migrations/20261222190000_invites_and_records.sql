-- Invitaciones con enlace, historial de cobros y correcciones en reservas y horario.
--
--   * Quien administrará un gimnasio lo reclama con un enlace de un solo uso, que caduca.
--   * Al borrar una cuenta, el gimnasio conserva sus cobros sin datos personales.
--   * Una sesión cerrada en el servidor deja de dar acceso al momento.

-- ---------------------------------------------------------------------------
-- Sesiones
-- ---------------------------------------------------------------------------

-- Un token sigue firmado hasta que caduca aunque su sesión ya no exista (salir, cambiar la
-- contraseña). Los tokens sin `session_id` no vienen de un inicio de sesión de la app.
create function private.session_alive() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.jwt() ->> 'session_id' is null
    or exists (select 1 from auth.sessions where id = (auth.jwt() ->> 'session_id')::uuid);
$$;

create or replace function private.my_gyms(p_role public.member_role default 'athlete') returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.gym_id from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.user_id = auth.uid() and p.status = 'active' and p.role >= p_role and g.active
    and (select private.session_alive());
$$;

create or replace function private.my_profiles() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.user_id = auth.uid() and p.status = 'active' and g.active
    and (select private.session_alive());
$$;

create or replace function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.session_alive()
    and exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Invitaciones
-- ---------------------------------------------------------------------------

-- Solo se guarda la huella del enlace. Las invitaciones anteriores no tienen: quedan caducadas
-- y hay que crearles un enlace.
alter table public.gym_invites
  add column token_hash text unique,
  add column expires_at timestamptz not null default now(),
  -- Cuenta que se creó desde el enlace y aún no ha confirmado el correo.
  add column accepted_by uuid references auth.users (id) on delete set null;
alter table public.gym_invites alter column expires_at set default now() + interval '7 days';
create index on public.gym_invites (accepted_by);

create function private.hash(p_text text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_text, 'UTF8')), 'hex');
$$;

-- Huella del correo de quien borró su cuenta estando bloqueado: si vuelve, sigue bloqueado.
create table public.gym_blocked_emails (
  gym_id uuid not null references public.gyms (id) on delete cascade,
  email_hash text not null,
  primary key (gym_id, email_hash)
);

create function private.blocked_hash(p_gym uuid, p_email text) returns text
language sql immutable set search_path = '' as $$
  select private.hash(p_gym || ':' || lower(trim(p_email)));
$$;

create or replace function private.create_profile(
  p_user uuid, p_gym uuid, p_role public.member_role, p_status public.member_status
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.member_status := p_status;
begin
  delete from public.gym_blocked_emails b using auth.users u
  where u.id = p_user and b.gym_id = p_gym and b.email_hash = private.blocked_hash(p_gym, u.email);
  -- Desde aquí el bloqueo está en la ficha, donde el gimnasio lo ve y puede levantarlo.
  if found and p_status = 'pending' then v_status := 'blocked'; end if;

  insert into public.profiles (user_id, gym_id, email, full_name, phone, role, status)
  select u.id, p_gym, coalesce(u.email, ''),
    coalesce(o.full_name, left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(u.email, '@', 1), ''), 'Sin nombre'), 80)),
    coalesce(o.phone, left(nullif(trim(u.raw_user_meta_data ->> 'phone'), ''), 30)),
    p_role, v_status
  from auth.users u
  left join lateral (select full_name, phone from public.profiles
    where user_id = u.id order by created_at desc limit 1) o on true
  where u.id = p_user
  on conflict (user_id, gym_id) do nothing;
end;
$$;

create function private.make_admin(p_user uuid, p_gym uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.create_profile(p_user, p_gym, 'admin', 'active');
  update public.profiles set role = 'admin', status = 'active'
  where user_id = p_user and gym_id = p_gym;
end;
$$;

drop function private.claim_invites(uuid);

-- La cuenta creada desde el enlace administra el gimnasio en cuanto confirma el correo.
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
  end if;
  return null;
end;
$$;

-- Lo que se enseña al abrir el enlace. Nada si no existe o ha caducado.
create function public.get_invite(p_token text) returns table (gym_name text, email text)
language sql stable security definer set search_path = '' as $$
  select g.name, i.email from public.gym_invites i join public.gyms g on g.id = i.gym_id
  where i.token_hash = private.hash(p_token) and i.expires_at > now();
$$;

-- Con una cuenta que ya existía. Se exige haber entrado con contraseña: así queda claro que
-- quien tiene el enlace es también quien conoce la contraseña de la cuenta.
create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.gym_invites;
  v_email text;
begin
  if auth.uid() is null or not private.session_alive() then raise exception 'not_allowed'; end if;
  select * into v_invite from public.gym_invites
  where token_hash = private.hash(p_token) and expires_at > now() for update;
  if not found then raise exception 'invite_not_found'; end if;
  select lower(email) into v_email from auth.users
  where id = auth.uid() and email_confirmed_at is not null;
  if v_email is distinct from v_invite.email then raise exception 'invite_other_email'; end if;
  if not coalesce(auth.jwt() -> 'amr' @> '[{"method": "password"}]', false) then
    raise exception 'password_needed';
  end if;
  delete from public.gym_invites where gym_id = v_invite.gym_id and email = v_invite.email;
  perform private.make_admin(auth.uid(), v_invite.gym_id);
  return v_invite.gym_id;
end;
$$;

drop function public.create_gym(text, text, text);
drop function public.add_gym_admin(uuid, text);
drop function public.list_gyms();

-- Devuelve el final del enlace, que no se puede volver a consultar. Repetirla con el mismo
-- correo crea otro y anula el anterior.
create function public.add_gym_admin(p_gym uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  insert into public.gym_invites (gym_id, email, token_hash)
  values (p_gym, lower(trim(p_email)), private.hash(v_token))
  on conflict (gym_id, email) do update
    set token_hash = excluded.token_hash, expires_at = excluded.expires_at, accepted_by = null;
  return v_token;
end;
$$;

create function public.create_gym(p_name text, p_code text, p_admin_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  insert into public.gyms (name, code) values (trim(p_name), lower(trim(p_code))) returning id into v_id;
  return public.add_gym_admin(v_id, p_admin_email);
end;
$$;

create function public.revoke_gym_invite(p_gym uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  delete from public.gym_invites where gym_id = p_gym and email = lower(trim(p_email));
end;
$$;

-- `expired` es la parte de `invited` cuyo enlace ya no sirve.
create function public.list_gyms() returns table (
  id uuid, name text, code text, active boolean, members int, admins text[], invited text[], expired text[]
)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.code, g.active,
    (select count(*)::int from public.profiles p where p.gym_id = g.id and p.status = 'active'),
    array(select p.email from public.profiles p
      where p.gym_id = g.id and p.role = 'admin' and p.status = 'active' order by 1),
    array(select i.email from public.gym_invites i where i.gym_id = g.id order by 1),
    array(select i.email from public.gym_invites i where i.gym_id = g.id and i.expires_at <= now() order by 1)
  from public.gyms g
  where private.is_platform_admin()
  order by g.active desc, g.name;
$$;

-- ---------------------------------------------------------------------------
-- Cuentas borradas: cobros y bloqueos
-- ---------------------------------------------------------------------------

-- Sin nombre, correo ni identificador de la persona.
create table public.past_payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id),
  plan_name text not null,
  price_cents int not null,
  starts_on date not null,
  ends_on date not null
);
create index on public.past_payments (gym_id, starts_on desc);

create function private.keep_records() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.past_payments (gym_id, plan_name, price_cents, starts_on, ends_on)
  select old.gym_id, plan_name, price_cents, starts_on, ends_on
  from public.memberships where profile_id = old.id and paid;
  if old.status = 'blocked' then
    insert into public.gym_blocked_emails (gym_id, email_hash)
    values (old.gym_id, private.blocked_hash(old.gym_id, old.email)) on conflict do nothing;
  end if;
  return old;
end;
$$;
create trigger profiles_keep_records before delete on public.profiles
  for each row execute function private.keep_records();

-- ---------------------------------------------------------------------------
-- Lista de espera: quien no llegó a entrar no gasta la clase
-- ---------------------------------------------------------------------------

create or replace function private.pick_membership(p_profile uuid, p_session uuid, p_starts_at timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := private.tz(private.gym_of_profile(p_profile));
  v_day date := (p_starts_at at time zone v_tz)::date;
  v_week date := date_trunc('week', v_day)::date;
  v_membership public.memberships;
  v_used int;
  v_any boolean := false;
begin
  for v_membership in
    select * from public.memberships
    where profile_id = p_profile and v_day between starts_on and ends_on
    order by kind, ends_on, id  -- primero mensuales, luego el bono que caduca antes
    for update
  loop
    v_any := true;
    if v_membership.kind = 'monthly' then
      if v_membership.weekly_limit is null then return v_membership.id; end if;
      select count(*) into v_used
      from public.bookings b
      join public.memberships m on m.id = b.membership_id
      join public.class_sessions s on s.id = b.session_id
      where b.profile_id = p_profile and m.kind = 'monthly' and b.session_id <> p_session
        and b.status <> 'cancelled' and not (b.status = 'waitlisted' and s.starts_at <= now())
        and date_trunc('week', s.starts_at at time zone v_tz)::date = v_week;
      if v_used < v_membership.weekly_limit then return v_membership.id; end if;
    else
      select count(*) into v_used
      from public.bookings b
      join public.class_sessions s on s.id = b.session_id
      where b.membership_id = v_membership.id and b.session_id <> p_session
        and b.status <> 'cancelled' and not (b.status = 'waitlisted' and s.starts_at <= now());
      if v_used < v_membership.credits then return v_membership.id; end if;
    end if;
  end loop;

  if v_any then raise exception 'plan_limit_reached'; end if;
  raise exception 'no_membership';
end;
$$;

create or replace function public.get_memberships(p_profile uuid) returns table (
  id uuid, plan_name text, kind public.plan_kind, weekly_limit int, credits int, price_cents int,
  starts_on date, ends_on date, paid boolean, current boolean, used int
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
           = date_trunc('week', n.today::timestamp) end)
  from public.memberships m
  cross join lateral (select private.tz(private.gym_of_profile(p_profile)) as tz) z
  cross join lateral (select z.tz, (now() at time zone z.tz)::date as today) n
  where m.profile_id = p_profile
    and (p_profile in (select private.my_profiles())
      or private.has_role(private.gym_of_profile(p_profile), 'admin'))
  order by m.ends_on desc, m.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Zona horaria: las clases pendientes conservan su hora local
-- ---------------------------------------------------------------------------

create function private.apply_timezone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.class_sessions
  set starts_at = (starts_at at time zone old.timezone) at time zone new.timezone
  where gym_id = new.id
    and greatest(starts_at, (starts_at at time zone old.timezone) at time zone new.timezone) > now();
  return null;
end;
$$;
-- Los disparadores van por orden alfabético: este tiene que ir antes que `gyms_generate`,
-- que si no crearía otra vez las clases a la hora nueva.
create trigger gyms_apply_timezone after update of timezone on public.gyms
  for each row when (new.timezone <> old.timezone)
  execute function private.apply_timezone();

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------

create or replace function public.update_member(
  p_profile uuid, p_role public.member_role, p_status public.member_status
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_profile(p_profile);
begin
  -- De uno en uno por gimnasio, y el permiso se comprueba después de esperar: así dos personas
  -- no pueden quitarse el rol a la vez y dejarlo sin nadie.
  perform 1 from public.gyms where id = v_gym for no key update;
  if not private.has_role(v_gym, 'admin') then raise exception 'not_allowed'; end if;
  if p_profile in (select private.my_profiles()) then raise exception 'cannot_edit_self'; end if;
  update public.profiles set role = p_role, status = p_status where id = p_profile;
  if p_status <> 'active' then perform private.release_future_bookings(p_profile); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.past_payments, public.gym_blocked_emails from anon, authenticated;
revoke all on function private.session_alive(), private.hash(text), private.blocked_hash(uuid, text),
  private.make_admin(uuid, uuid), private.keep_records(), private.apply_timezone() from public;
revoke all on function public.get_invite(text), public.accept_invite(text),
  public.add_gym_admin(uuid, text), public.create_gym(text, text, text),
  public.revoke_gym_invite(uuid, text), public.list_gyms() from public, anon, authenticated;
grant execute on function public.get_invite(text) to anon;
grant execute on function public.get_invite(text), public.accept_invite(text),
  public.add_gym_admin(uuid, text), public.create_gym(text, text, text),
  public.revoke_gym_invite(uuid, text), public.list_gyms() to authenticated;

alter table public.gym_blocked_emails enable row level security;  -- sin políticas: solo por funciones
alter table public.past_payments enable row level security;
grant select on public.past_payments to authenticated;
create policy "leer" on public.past_payments for select to authenticated
  using (gym_id in (select private.my_gyms('admin')));
