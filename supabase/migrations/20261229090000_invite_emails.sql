-- La invitación llega sola al correo, y se puede aceptar aunque no se abra el enlace.
--
--   * Al crear una invitación, la app pide a la Edge Function `invite-email` que la mande. Aquí se decide
--     si se puede y a quién: la función no se fía de nada de lo que diga la app.
--   * El plan gratuito de Resend da 100 correos al día para todo, y sin el de confirmar la cuenta nadie
--     puede entrar. Por eso las invitaciones de los centros tienen un tope, que deja sitio a esos.
--   * Quien se registra por su cuenta con el correo invitado ve la invitación al entrar. Antes se quedaba
--     en una pantalla que le pedía un código que no tiene.

-- Lo enviado en las últimas horas. Solo huellas: del enlace y del correo.
create table private.invite_emails (
  token_hash text primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  email_hash text not null,
  by_platform boolean not null,
  created_at timestamptz not null default now()
);
create index on private.invite_emails (gym_id);
create index on private.invite_emails (created_at);
revoke all on private.invite_emails from public, anon, authenticated;

-- Apunta el envío y devuelve lo que lleva el correo. Un enlace se manda una sola vez.
create function public.invite_email(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text := private.hash(p_token);
  v_platform boolean := true;
  v_gym uuid;
  v_email text;
  v_since timestamptz := now() - interval '24 hours';
begin
  select gym_id, email into v_gym, v_email from public.gym_invites where token_hash = v_hash and expires_at > now();
  if not found then
    v_platform := false;
    select gym_id, email into v_gym, v_email from public.member_invites where token_hash = v_hash and expires_at > now();
    if not found then raise exception 'invite_not_found'; end if;
  end if;
  if not (v_platform and private.is_platform_admin() or not v_platform and private.has_role(v_gym, 'admin')) then
    raise exception 'not_allowed';
  end if;

  -- De uno en uno, para que dos a la vez no se salten el tope.
  perform pg_advisory_xact_lock(hashtextextended('invite_emails', 0));
  if exists (select 1 from private.invite_emails where token_hash = v_hash) then raise exception 'email_already_sent'; end if;
  -- Que nadie use la app para llenarle el buzón a otra persona.
  if (select count(*) from private.invite_emails where email_hash = private.hash(v_email) and created_at > v_since) >= 3 then
    raise exception 'email_too_many';
  end if;
  if not v_platform and (
    (select count(*) from private.invite_emails where gym_id = v_gym and not by_platform and created_at > v_since) >= 25
    or (select count(*) from private.invite_emails where not by_platform and created_at > v_since) >= 40
  ) then
    raise exception 'email_limit';
  end if;
  insert into private.invite_emails (token_hash, gym_id, email_hash, by_platform)
  values (v_hash, v_gym, private.hash(v_email), v_platform);
  return jsonb_build_object('to', v_email, 'gym', (select name from public.gyms where id = v_gym), 'admin', v_platform);
end;
$$;

select cron.schedule('clean-invite-emails', '45 3 * * *',
  $$delete from private.invite_emails where created_at < now() - interval '2 days'$$);

-- ---------------------------------------------------------------------------
-- Aceptar sin el enlace
-- ---------------------------------------------------------------------------

-- Lo que hacía `accept_invite`, a partir de la huella. Igual que antes: el correo tiene que ser el invitado;
-- para administrar se exige haber entrado con contraseña, y a un socio le vale también haber demostrado
-- que el correo es suyo.
create function private.take_invite(p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid;
  v_invited text;
  v_admin boolean := true;
  v_email text;
begin
  if auth.uid() is null or not private.session_alive() then raise exception 'not_allowed'; end if;
  select gym_id, email into v_gym, v_invited from public.gym_invites
  where token_hash = p_hash and expires_at > now() for update;
  if not found then
    v_admin := false;
    select i.gym_id, i.email into v_gym, v_invited
    from public.member_invites i join public.gyms g on g.id = i.gym_id
    where i.token_hash = p_hash and i.expires_at > now() and g.active for update of i;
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

create or replace function public.accept_invite(p_token text) returns uuid
language sql security definer set search_path = '' as $$
  select private.take_invite(private.hash(p_token));
$$;

-- Las invitaciones de quien pregunta. Sin el enlace no basta con tener el correo confirmado: tiene que haber
-- demostrado que es suyo (`claim_email`), porque la cuenta la pudo crear otra persona.
create function private.my_invites() returns table (gym_id uuid, role public.member_role, token_hash text)
language sql stable security definer set search_path = '' as $$
  with me as (
    select lower(email) as email from auth.users
    where id = auth.uid() and private.session_alive() and private.owns_email(id)
  )
  select i.gym_id, 'admin'::public.member_role, i.token_hash from public.gym_invites i join me using (email)
  where i.expires_at > now()
  union all
  select i.gym_id, 'athlete'::public.member_role, i.token_hash from public.member_invites i join me using (email)
  where i.expires_at > now();
$$;

create function public.my_invites() returns table (gym_id uuid, gym_name text, role public.member_role)
language sql stable security definer set search_path = '' as $$
  -- Si en un centro tiene las dos, la de administrar.
  select distinct on (g.id) g.id, g.name, i.role
  from private.my_invites() i join public.gyms g on g.id = i.gym_id and (g.active or i.role = 'admin')
  -- A quien bloquearon, la invitación no le devuelve el acceso.
  where i.role = 'admin' or not exists (
    select 1 from public.profiles p where p.user_id = auth.uid() and p.gym_id = g.id and p.status = 'blocked')
  order by g.id, i.role desc;
$$;

create function public.accept_my_invite(p_gym uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
begin
  select token_hash into v_hash from private.my_invites() where gym_id = p_gym order by role desc limit 1;
  if not found then raise exception 'invite_not_found'; end if;
  return private.take_invite(v_hash);
end;
$$;

-- Los envíos son datos de paso: fuera de la copia de seguridad.
create or replace function private.backup_tables() returns setof regclass
language sql stable set search_path = '' as $$
  select c.oid::regclass
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and (
    n.nspname = 'public' and c.relname <> 'platform_docs'  -- se vuelve a subir con `docs:publish`
    or n.nspname = 'private' and c.relname not in (
      'platform_doc_parts', 'web_checks', 'app_errors', 'failed_codes', 'push_queue', 'push_receipts', 'backups',
      'invite_emails')
    or n.nspname = 'auth' and c.relname in ('users', 'identities'))
  order by n.nspname, c.relname;
$$;

revoke all on function private.take_invite(text), private.my_invites() from public;
revoke all on function public.invite_email(text), public.my_invites(), public.accept_my_invite(uuid)
  from public, anon, authenticated;
grant execute on function public.invite_email(text), public.my_invites(), public.accept_my_invite(uuid) to authenticated;
