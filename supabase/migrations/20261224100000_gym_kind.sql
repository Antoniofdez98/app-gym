-- Tipo de centro: box, gimnasio o estudio de barre y pilates. Decide los nombres que usa la app, las
-- actividades que propone y si hay ranking. No cambia datos ni permisos: se puede elegir otro en Ajustes.

alter table public.gyms
  add column kind text not null default 'box' check (kind in ('box', 'gym', 'studio'));
grant update (kind) on public.gyms to authenticated; -- solo la administración, por la política «editar»

drop function public.create_gym(text, text, text);
create function public.create_gym(p_name text, p_code text, p_admin_email text, p_kind text default 'box') returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  insert into public.gyms (name, code, kind) values (trim(p_name), lower(trim(p_code)), p_kind) returning id into v_id;
  return public.add_gym_admin(v_id, p_admin_email);
end;
$$;
revoke all on function public.create_gym(text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_gym(text, text, text, text) to authenticated;

-- La página de venta pregunta qué tipo de centro es. Es opcional.
alter table public.contact_requests add column kind text check (char_length(kind) <= 40);

drop function public.request_contact(text, text, text, text, text, text);
create function public.request_contact(
  p_name text, p_gym_name text, p_email text, p_phone text default null, p_members text default null, p_message text default null,
  p_kind text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_who text := 'contact:' || private.caller();
begin
  if exists (select 1 from private.failed_codes
      where who = v_who and failures >= 5 and since > now() - interval '1 hour')
    or (select count(*) >= 200 from public.contact_requests where created_at > now() - interval '1 day') then
    raise exception 'too_many_requests';
  end if;
  insert into public.contact_requests (name, gym_name, email, phone, members, message, kind)
  values (trim(p_name), trim(p_gym_name), lower(trim(p_email)), nullif(trim(p_phone), ''),
    nullif(trim(p_members), ''), nullif(trim(p_message), ''), nullif(trim(p_kind), ''));
  if v_who is not null then
    insert into private.failed_codes as f values (v_who, 1, now())
    on conflict (who) do update set
      failures = case when f.since > now() - interval '1 hour' then f.failures + 1 else 1 end,
      since = case when f.since > now() - interval '1 hour' then f.since else now() end;
  end if;
end;
$$;
revoke all on function public.request_contact(text, text, text, text, text, text, text) from public;
grant execute on function public.request_contact(text, text, text, text, text, text, text) to anon, authenticated;
