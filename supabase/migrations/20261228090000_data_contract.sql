-- El contrato de datos (encargo del tratamiento) se lee y se acepta en la app.
--
--   * Apagado mientras quien lleva la plataforma no active un texto en su panel: entonces nadie ve nada.
--   * El texto está en la base de datos, no en el repositorio, y se puede cambiar. Una vez activado
--     queda fijo: cambiarlo es activar otro, y se sabe siempre cuál aceptó cada centro.
--   * Hasta aceptarlo, el centro no puede añadir a nadie. Lo demás sigue igual, también para quien ya
--     estaba dentro. Quien aceptó un texto anterior ve el nuevo, pero no se le para nada.
--   * Los centros que lo firman aparte, o que no lo necesitan (los de demostración), se marcan en el panel.

create table public.data_contracts (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 1 and 100000),
  updated_at timestamptz not null default now(),
  -- La primera vez que se activó. Sin fecha es un borrador, que solo ve la plataforma.
  published_at timestamptz,
  active boolean not null default false check (not active or published_at is not null)
);
create unique index on public.data_contracts (active) where active;
create unique index on public.data_contracts ((true)) where published_at is null;

-- La prueba de quién aceptó, cuándo y qué. No se cambia ni se borra: ni con la cuenta de quien
-- firmó ni con el centro, que hay que vaciar a mano.
create table public.contract_acceptances (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id),
  contract_id uuid not null references public.data_contracts (id),
  company text not null check (char_length(company) between 2 and 120),
  tax_id text not null check (tax_id ~ '^[0-9A-Z][0-9]{7}[0-9A-Z]$'),
  address text not null check (char_length(address) between 5 and 200),
  signer text not null check (char_length(signer) between 3 and 120),
  signer_id text not null check (signer_id ~ '^[0-9A-Z][0-9]{7}[0-9A-Z]$'),
  signer_role text not null check (char_length(signer_role) between 2 and 80),
  -- A dónde se le escribe sobre los datos.
  contact_email text not null check (contact_email like '%_@_%' and char_length(contact_email) <= 254),
  -- La cuenta con la que se aceptó. El correo queda aunque se borre.
  accepted_by uuid references auth.users (id) on delete set null,
  account_email text not null,
  accepted_at timestamptz not null default now(),
  unique (gym_id, contract_id)
);
create index on public.contract_acceptances (contract_id);
create index on public.contract_acceptances (accepted_by);

create table private.contract_waivers (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Le falta: hay un texto activo, no lo tiene firmado aparte y nunca ha aceptado ninguno.
create function private.lacks_contract(p_gym uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.data_contracts where active)
    and not exists (select 1 from private.contract_waivers where gym_id = p_gym)
    and not exists (select 1 from public.contract_acceptances where gym_id = p_gym);
$$;

-- ---------------------------------------------------------------------------
-- Sin contrato no se añade a nadie
-- ---------------------------------------------------------------------------

create function private.require_contract() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.lacks_contract(new.gym_id) then raise exception 'contract_needed'; end if;
  return new;
end;
$$;
create trigger member_invites_contract before insert on public.member_invites
  for each row execute function private.require_contract();
create trigger member_imports_contract before insert on public.member_imports
  for each row execute function private.require_contract();

-- Igual que antes, y no acepta un alta sin contrato. No va en un disparador de `profiles`: las
-- invitaciones hechas antes de activarlo tienen que seguir sirviendo.
create or replace function public.update_member(
  p_profile uuid, p_role public.member_role, p_status public.member_status
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_profile(p_profile);
  v_was boolean;
  v_is boolean := p_role = 'admin' and p_status = 'active';
  v_status public.member_status;
begin
  -- De uno en uno por gimnasio, y el permiso se comprueba después de esperar: así dos personas
  -- no pueden quitarse el rol a la vez y dejarlo sin nadie.
  perform 1 from public.gyms where id = v_gym for no key update;
  if not private.has_role(v_gym, 'admin') then raise exception 'not_allowed'; end if;
  if p_profile in (select private.my_profiles()) then raise exception 'cannot_edit_self'; end if;
  select role = 'admin' and status = 'active', status into v_was, v_status from public.profiles where id = p_profile;
  if v_status = 'pending' and p_status = 'active' and private.lacks_contract(v_gym) then
    raise exception 'contract_needed';
  end if;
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
-- El centro
-- ---------------------------------------------------------------------------

-- El texto que le toca aceptar, si hay alguno. `required`: hasta entonces no puede añadir socios.
create function public.contract_to_accept(p_gym uuid) returns table (contract_id uuid, required boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, private.lacks_contract(p_gym)
  from public.data_contracts c
  where c.active and private.has_role(p_gym, 'admin')
    and not exists (select 1 from private.contract_waivers w where w.gym_id = p_gym)
    and not exists (select 1 from public.contract_acceptances a where a.gym_id = p_gym and a.contract_id = c.id);
$$;

-- `p_contract` es el texto que se ha leído: si mientras tanto se ha activado otro, hay que leer ese.
create function public.accept_contract(
  p_gym uuid, p_contract uuid, p_company text, p_tax_id text, p_address text,
  p_signer text, p_signer_id text, p_signer_role text, p_contact_email text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role(p_gym, 'admin') then raise exception 'not_allowed'; end if;
  -- Bloqueado, para que no se pueda cambiar de texto a la vez que se acepta.
  perform 1 from public.data_contracts where id = p_contract and active for share;
  if not found then raise exception 'contract_changed'; end if;
  insert into public.contract_acceptances (gym_id, contract_id, company, tax_id, address, signer, signer_id,
    signer_role, contact_email, accepted_by, account_email)
  select p_gym, p_contract, trim(p_company), private.clean_tax_id(p_tax_id), trim(p_address), trim(p_signer),
    private.clean_tax_id(p_signer_id), trim(p_signer_role), lower(trim(p_contact_email)), u.id, u.email
  from auth.users u where u.id = auth.uid()
  on conflict (gym_id, contract_id) do nothing; -- otra persona del centro se ha adelantado
end;
$$;

-- ---------------------------------------------------------------------------
-- La plataforma
-- ---------------------------------------------------------------------------

-- Guarda el borrador. Hay uno como mucho, y no lo ve nadie más hasta que se activa.
create function public.save_contract_draft(p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  insert into public.data_contracts (body) values (trim(p_body))
  on conflict ((true)) where published_at is null do update set body = excluded.body, updated_at = now();
end;
$$;

create function public.activate_contract(p_contract uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_body text;
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  lock table public.data_contracts in share row exclusive mode;
  select body into v_body from public.data_contracts where id = p_contract;
  if not found then raise exception 'contract_changed'; end if;
  -- Lo que está entre dobles corchetes falta por rellenar.
  if v_body like '%[[%' then raise exception 'contract_unfinished'; end if;
  update public.data_contracts set active = false where active and id <> p_contract;
  update public.data_contracts set active = true, published_at = coalesce(published_at, now()) where id = p_contract;
end;
$$;

-- Deja de pedirse. Lo ya aceptado se conserva.
create function public.deactivate_contract() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  update public.data_contracts set active = false where active;
end;
$$;

create function public.set_contract_waiver(p_gym uuid, p_waived boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  if p_waived then
    insert into private.contract_waivers (gym_id) values (p_gym) on conflict do nothing;
  else
    delete from private.contract_waivers where gym_id = p_gym;
  end if;
end;
$$;

create function public.waived_gyms() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select gym_id from private.contract_waivers where private.is_platform_admin();
$$;

create function private.clean_tax_id(p_text text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(p_text, '[\s.-]', '', 'g'));
$$;

-- Los textos que puede leer quien administra: el que le toca aceptar y los que aceptó su centro. El
-- texto lleva datos de quien lo firma por la plataforma, así que no lo lee nadie más.
create function private.my_contracts() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.contract_id from private.my_gyms('admin') as gym cross join lateral public.contract_to_accept(gym) c
  union
  select a.contract_id from public.contract_acceptances a where a.gym_id in (select private.my_gyms('admin'));
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.data_contracts, public.contract_acceptances, private.contract_waivers from anon, authenticated;
alter table public.data_contracts enable row level security;
alter table public.contract_acceptances enable row level security;
alter table private.contract_waivers enable row level security;
grant select on public.data_contracts, public.contract_acceptances to authenticated;
create policy "leer" on public.data_contracts for select to authenticated
  using ((select public.is_platform_admin()) or id in (select private.my_contracts()));
create policy "leer" on public.contract_acceptances for select to authenticated
  using ((select public.is_platform_admin()) or gym_id in (select private.my_gyms('admin')));

revoke all on function private.lacks_contract(uuid), private.require_contract(), private.clean_tax_id(text), private.my_contracts() from public;
grant execute on function private.my_contracts() to authenticated;
revoke all on function public.contract_to_accept(uuid), public.accept_contract(uuid, uuid, text, text, text, text, text, text, text),
  public.save_contract_draft(text), public.activate_contract(uuid), public.deactivate_contract(),
  public.set_contract_waiver(uuid, boolean), public.waived_gyms() from public, anon, authenticated;
grant execute on function public.contract_to_accept(uuid), public.accept_contract(uuid, uuid, text, text, text, text, text, text, text),
  public.save_contract_draft(text), public.activate_contract(uuid), public.deactivate_contract(),
  public.set_contract_waiver(uuid, boolean), public.waived_gyms() to authenticated;
