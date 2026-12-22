-- Búsqueda de socios en el servidor, registro de administradores, permisos y límites.
--
--   * Los entrenadores ya no leen `profiles`: ven nombres por funciones, sin correo ni teléfono.
--   * `admin_log` cuenta a cada gimnasio quién entra y sale de su administración.
--   * Lo que se cree a partir de aquí en `public` nace sin permisos para la app.

-- ---------------------------------------------------------------------------
-- Registro de administradores
-- ---------------------------------------------------------------------------

create table public.admin_log (
  id bigint generated always as identity primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  created_at timestamptz not null default now(),
  email text not null,
  action text not null check (action in ('invited', 'invite_revoked', 'admin_added', 'admin_removed')),
  -- Lo hizo quien lleva la plataforma, no alguien del gimnasio.
  by_platform boolean not null
);
create index on public.admin_log (gym_id, created_at desc);

create or replace function private.make_admin(p_user uuid, p_gym uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.create_profile(p_user, p_gym, 'admin', 'active');
  update public.profiles set role = 'admin', status = 'active'
  where user_id = p_user and gym_id = p_gym;
  insert into public.admin_log (gym_id, email, action, by_platform)
  select p_gym, email, 'admin_added', true from public.profiles where user_id = p_user and gym_id = p_gym;
end;
$$;

create or replace function public.add_gym_admin(p_gym uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_email text := lower(trim(p_email));
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  insert into public.gym_invites (gym_id, email, token_hash)
  values (p_gym, v_email, private.hash(v_token))
  on conflict (gym_id, email) do update
    set token_hash = excluded.token_hash, expires_at = excluded.expires_at, accepted_by = null;
  insert into public.admin_log (gym_id, email, action, by_platform) values (p_gym, v_email, 'invited', true);
  return v_token;
end;
$$;

create or replace function public.revoke_gym_invite(p_gym uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  delete from public.gym_invites where gym_id = p_gym and email = lower(trim(p_email));
  if found then
    insert into public.admin_log (gym_id, email, action, by_platform)
    values (p_gym, lower(trim(p_email)), 'invite_revoked', true);
  end if;
end;
$$;

create or replace function public.update_member(
  p_profile uuid, p_role public.member_role, p_status public.member_status
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_profile(p_profile);
  v_was boolean;
  v_is boolean := p_role = 'admin' and p_status = 'active';
begin
  -- De uno en uno por gimnasio, y el permiso se comprueba después de esperar: así dos personas
  -- no pueden quitarse el rol a la vez y dejarlo sin nadie.
  perform 1 from public.gyms where id = v_gym for no key update;
  if not private.has_role(v_gym, 'admin') then raise exception 'not_allowed'; end if;
  if p_profile in (select private.my_profiles()) then raise exception 'cannot_edit_self'; end if;
  select role = 'admin' and status = 'active' into v_was from public.profiles where id = p_profile;
  update public.profiles set role = p_role, status = p_status where id = p_profile;
  if v_was <> v_is then
    insert into public.admin_log (gym_id, email, action, by_platform)
    select v_gym, email, case when v_is then 'admin_added' else 'admin_removed' end, false
    from public.profiles where id = p_profile;
  end if;
  if p_status <> 'active' then perform private.release_future_bookings(p_profile); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Socios
-- ---------------------------------------------------------------------------

drop policy "leer" on public.profiles;
create policy "leer" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or gym_id in (select private.my_gyms('admin')));

-- De 50 en 50. A los entrenadores solo les da nombres de gente activa.
create function public.search_members(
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
    a.admin and exists (select 1 from public.memberships u where u.profile_id = p.id and not u.paid),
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

-- Altas por aceptar, cobros pendientes y tarifas que acaban en una semana.
create function public.get_pending_tasks(p_gym uuid) returns table (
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
  where status = 'active' and exists (select 1 from public.memberships m where m.profile_id = people.id and not m.paid)
  union all
  select 'ending', id, full_name, l.ends_on from people
  cross join lateral (select max(m.ends_on) as ends_on from public.memberships m where m.profile_id = people.id) l
  where status = 'active' and l.ends_on between today and today + 7
  order by 3, 2;
$$;

create function public.list_coaches(p_gym uuid) returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name from public.profiles p
  where p.gym_id = p_gym and p.role <> 'athlete' and p.status = 'active' and private.has_role(p_gym, 'coach')
  order by p.full_name;
$$;

create function public.get_roster(p_session uuid) returns table (
  id uuid, status public.booking_status, profile_id uuid, full_name text
)
language sql stable security definer set search_path = '' as $$
  select b.id, b.status, b.profile_id, p.full_name
  from public.bookings b join public.profiles p on p.id = b.profile_id
  where b.session_id = p_session and b.status <> 'cancelled'
    and private.has_role(private.gym_of_session(p_session), 'coach')
  order by b.queued_at;
$$;

update public.profiles set full_name = 'Sin nombre' where trim(full_name) = '';
alter table public.profiles add check (trim(full_name) <> '');

-- ---------------------------------------------------------------------------
-- Clases y resultados
-- ---------------------------------------------------------------------------

create or replace function public.set_attendance(p_booking uuid, p_status public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_starts timestamptz;
begin
  select s.starts_at into v_starts
  from public.bookings b join public.class_sessions s on s.id = b.session_id
  where b.id = p_booking and private.has_role(s.gym_id, 'coach');
  if not found then raise exception 'not_allowed'; end if;
  if p_status not in ('booked', 'attended', 'no_show') then raise exception 'invalid_status'; end if;
  -- Se puede empezar a pasar lista un poco antes, mientras la gente va llegando.
  if p_status <> 'booked' and v_starts > now() + interval '30 minutes' then
    raise exception 'class_not_started';
  end if;
  update public.bookings set status = p_status
  where id = p_booking and status in ('booked', 'attended', 'no_show');
  if not found then raise exception 'not_cancellable'; end if;
end;
$$;

create function private.check_score() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.score = 0 and exists (select 1 from public.wods where id = new.wod_id and score_type = 'time') then
    raise exception 'invalid_score';
  end if;
  return new;
end;
$$;
create trigger wod_results_score before insert or update of score on public.wod_results
  for each row execute function private.check_score();

-- ---------------------------------------------------------------------------
-- Códigos de gimnasio: 20 fallos cada 10 minutos por persona o dirección
-- ---------------------------------------------------------------------------

create table private.failed_codes (
  who text primary key,
  failures int not null,
  since timestamptz not null
);

-- La dirección se guarda como huella. Null si no se conoce: entonces no se limita.
create function private.caller() returns text
language sql stable security definer set search_path = '' as $$
  select private.hash(coalesce(auth.uid()::text, h ->> 'cf-connecting-ip',
    trim(split_part(h ->> 'x-forwarded-for', ',', -1))))
  from (select nullif(current_setting('request.headers', true), '')::json as h) r;
$$;

create function private.find_gym(p_code text) returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  v_who text := private.caller();
  v_gym public.gyms;
begin
  if exists (select 1 from private.failed_codes
      where who = v_who and failures >= 20 and since > now() - interval '10 minutes') then
    raise exception 'too_many_attempts';
  end if;
  select * into v_gym from public.gyms where active and code = lower(trim(p_code));
  if not found and v_who is not null then
    insert into private.failed_codes as f values (v_who, 1, now())
    on conflict (who) do update set
      failures = case when f.since > now() - interval '10 minutes' then f.failures + 1 else 1 end,
      since = case when f.since > now() - interval '10 minutes' then f.since else now() end;
  end if;
  return v_gym;
end;
$$;

select cron.schedule('clean-failed-codes', '30 3 * * *',
  $$delete from private.failed_codes where since < now() - interval '1 day'$$);

create or replace function public.gym_by_code(p_code text) returns text
language sql volatile security definer set search_path = '' as $$
  select (private.find_gym(p_code)).name;
$$;

-- Null si el código no existe: un error desharía la cuenta de fallos.
create or replace function public.join_gym(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  v_gym := (private.find_gym(p_code)).id;
  if v_gym is null then return null; end if;
  if exists (select 1 from public.profiles where user_id = auth.uid() and gym_id = v_gym) then
    raise exception 'already_member';
  end if;
  perform private.create_profile(auth.uid(), v_gym, 'athlete', 'pending');
  return v_gym;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

-- Supabase da por defecto todos los permisos sobre lo nuevo a `anon` y `authenticated`.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

revoke all on public.admin_log from anon, authenticated;
revoke all on function private.check_score(), private.caller(), private.find_gym(text) from public;
revoke all on function public.search_members(uuid, text, text, int), public.get_pending_tasks(uuid),
  public.list_coaches(uuid), public.get_roster(uuid) from public, anon, authenticated;
grant execute on function public.search_members(uuid, text, text, int), public.get_pending_tasks(uuid),
  public.list_coaches(uuid), public.get_roster(uuid) to authenticated;

alter table public.admin_log enable row level security;
grant select on public.admin_log to authenticated;
create policy "leer" on public.admin_log for select to authenticated
  using (gym_id in (select private.my_gyms('admin')));
