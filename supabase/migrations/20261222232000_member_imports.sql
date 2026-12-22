-- Traer los socios de otra aplicación.
--
--   * Lo importado no crea cuentas: queda a la espera de que cada persona se registre en el
--     gimnasio con ese correo. Al confirmarlo entra sin que nadie la acepte, con su tarifa.
--   * Sin confirmar el correo no se aplica nada: si no, bastaría con registrarse con el de otra persona.
--   * No se le dice al gimnasio si alguien tiene cuenta en otro.
--   * Lo que nadie reclama se borra a los 90 días.

alter table public.plans add unique (gym_id, id);

create table public.member_imports (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%' and char_length(email) <= 254),
  full_name text not null check (trim(full_name) <> '' and char_length(full_name) <= 80),
  phone text check (char_length(phone) <= 30),
  -- La tarifa empieza el día que la persona entra y acaba cuando acababa la que traía.
  plan_id uuid,
  ends_on date,
  credits int check (credits >= 0),  -- bono: clases que le quedan; null = todas
  paid boolean not null default true,
  created_at timestamptz not null default now(),
  unique (gym_id, email),
  foreign key (gym_id, plan_id) references public.plans (gym_id, id),
  check (plan_id is null or ends_on is not null)
);

-- Aplica a una ficha lo importado con su correo. No hace nada si no hay, si el correo está sin
-- confirmar o si el gimnasio la tiene bloqueada.
create function private.claim_import(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_import public.member_imports;
  v_plan public.plans;
  v_today date;
begin
  select * into v_profile from public.profiles where id = p_profile for update;
  if not found or v_profile.status = 'blocked' then return; end if;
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

create function private.claim_import_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'profiles' then perform private.claim_import(new.id);
  else perform private.claim_import(id) from public.profiles where user_id = new.id;
  end if;
  return null;
end;
$$;
-- Los disparadores van por orden alfabético: este tiene que ir después de `profiles_notify_request`,
-- que mira si la persona está en lo importado.
create trigger profiles_use_import after insert or update of status on public.profiles
  for each row when (new.status <> 'blocked') execute function private.claim_import_trigger();
create trigger on_auth_user_import after update of email, email_confirmed_at on auth.users
  for each row when (new.email_confirmed_at is not null and (new.email is distinct from old.email
    or new.email_confirmed_at is distinct from old.email_confirmed_at))
  execute function private.claim_import_trigger();

-- Igual que antes, pero a quien se esperaba no se le anuncia como alta por aceptar: entra solo.
create or replace function private.notify_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_gym text;
begin
  select name into v_gym from public.gyms where id = new.gym_id;
  if new.status = 'pending' then
    if exists (select 1 from public.member_imports where gym_id = new.gym_id and email = lower(new.email)) then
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

-- `p_rows`: [{email, full_name, phone, plan_id, ends_on, credits, paid}]. Repetirla con las mismas
-- personas actualiza lo que aún no se ha reclamado.
--   waiting: esperan a que se registren. present: ya estaban en el gimnasio. blocked: no se tocan.
create function public.import_members(p_gym uuid, p_rows jsonb)
returns table (waiting int, present int, blocked int)
language plpgsql security definer set search_path = '' as $$
declare
  v_emails text[];
  v_profile uuid;
begin
  if not private.has_role(p_gym, 'admin') then raise exception 'not_allowed'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'import_too_big'; end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r (plan_id uuid)
      where r.plan_id is not null and not exists (select 1 from public.plans
        where id = r.plan_id and gym_id = p_gym and active)) then
    raise exception 'plan_not_found';
  end if;

  select array_agg(distinct lower(trim(r.email))) into v_emails from jsonb_to_recordset(p_rows) as r (email text);
  select count(*)::int into blocked from public.profiles
  where gym_id = p_gym and status = 'blocked' and lower(email) = any (v_emails);

  insert into public.member_imports as i (gym_id, email, full_name, phone, plan_id, ends_on, credits, paid)
  select distinct on (lower(trim(r.email))) p_gym, lower(trim(r.email)), trim(r.full_name),
    nullif(trim(r.phone), ''), r.plan_id, r.ends_on, r.credits, coalesce(r.paid, true)
  from jsonb_to_recordset(p_rows) as r (email text, full_name text, phone text, plan_id uuid,
    ends_on date, credits int, paid boolean)
  where not exists (select 1 from public.profiles p
    where p.gym_id = p_gym and p.status = 'blocked' and lower(p.email) = lower(trim(r.email)))
  on conflict (gym_id, email) do update set full_name = excluded.full_name, phone = excluded.phone,
    plan_id = excluded.plan_id, ends_on = excluded.ends_on, credits = excluded.credits,
    paid = excluded.paid, created_at = now();

  for v_profile in
    select id from public.profiles
    where gym_id = p_gym and status <> 'blocked' and lower(email) = any (v_emails) order by id
  loop
    perform private.claim_import(v_profile);
  end loop;

  select count(*)::int into waiting from public.member_imports where gym_id = p_gym and email = any (v_emails);
  present := coalesce(cardinality(v_emails), 0) - waiting - blocked;
  return next;
end;
$$;

select cron.schedule('clean-member-imports', '40 3 * * *',
  $$delete from public.member_imports where created_at < now() - interval '90 days'$$);

revoke all on public.member_imports from anon, authenticated;
alter table public.member_imports enable row level security;
grant select, delete on public.member_imports to authenticated;
create policy "leer" on public.member_imports for select to authenticated
  using (gym_id in (select private.my_gyms('admin')));
create policy "borrar" on public.member_imports for delete to authenticated
  using (gym_id in (select private.my_gyms('admin')));

revoke all on function private.claim_import(uuid), private.claim_import_trigger() from public;
revoke all on function public.import_members(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_members(uuid, jsonb) to authenticated;
