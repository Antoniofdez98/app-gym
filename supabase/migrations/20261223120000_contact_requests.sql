-- Solicitudes de información desde la página para boxes (`landing/`).
--
--   * No son de ningún gimnasio: las escribe quien aún no tiene cuenta y solo las lee la plataforma.
--   * Se borran solas al año, que es lo que promete el texto de privacidad de la página.

create table public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> '' and char_length(name) <= 80),
  gym_name text not null check (gym_name <> '' and char_length(gym_name) <= 80),
  email text not null check (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' and char_length(email) <= 254),
  phone text check (char_length(phone) <= 30),
  members text check (char_length(members) <= 30),
  message text check (char_length(message) <= 1000),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index on public.contact_requests (created_at desc);

-- Cinco por hora desde la misma dirección y 200 al día en total. La dirección se guarda como
-- huella, junto a la de los códigos equivocados, y se borra al día siguiente.
create function public.request_contact(
  p_name text, p_gym_name text, p_email text, p_phone text default null, p_members text default null, p_message text default null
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
  insert into public.contact_requests (name, gym_name, email, phone, members, message)
  values (trim(p_name), trim(p_gym_name), lower(trim(p_email)), nullif(trim(p_phone), ''),
    nullif(trim(p_members), ''), nullif(trim(p_message), ''));
  if v_who is not null then
    insert into private.failed_codes as f values (v_who, 1, now())
    on conflict (who) do update set
      failures = case when f.since > now() - interval '1 hour' then f.failures + 1 else 1 end,
      since = case when f.since > now() - interval '1 hour' then f.since else now() end;
  end if;
end;
$$;

select cron.schedule('clean-contact-requests', '40 3 * * *',
  $$delete from public.contact_requests where created_at < now() - interval '1 year'$$);

revoke all on public.contact_requests from anon, authenticated;
alter table public.contact_requests enable row level security;
grant select, delete, update (answered_at) on public.contact_requests to authenticated;
create policy "leer" on public.contact_requests for select to authenticated using ((select public.is_platform_admin()));
create policy "responder" on public.contact_requests for update to authenticated using ((select public.is_platform_admin()));
create policy "borrar" on public.contact_requests for delete to authenticated using ((select public.is_platform_admin()));

revoke all on function public.request_contact(text, text, text, text, text, text) from public;
grant execute on function public.request_contact(text, text, text, text, text, text) to anon, authenticated;
