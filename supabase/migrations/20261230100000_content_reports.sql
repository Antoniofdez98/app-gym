-- Denunciar un contenido. Las tiendas lo exigen a las apps donde se ve lo que ponen otras personas.
--
--   * Lo de una persona (su nombre, su foto o su resultado) lo revisa la administración de su centro, que
--     puede quitarle la foto o bloquearla. Lo del propio centro, y lo de quien lo administra, lo revisa quien
--     lleva la plataforma: nadie juzga lo suyo.
--   * A quien revisa no se le dice quién denuncia. Solo se guarda para que nadie denuncie sin parar.
--   * Se guarda el texto denunciado tal como estaba, por si se cambia antes de que alguien lo mire.

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  -- Si borra su cuenta, la denuncia sigue en pie.
  reporter_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('person', 'announcement', 'workout', 'centre')),
  -- La ficha denunciada. Si se borra, ya no queda nada que revisar.
  profile_id uuid references public.profiles (id) on delete cascade,
  -- El aviso o el entrenamiento. Sin referencia: la denuncia sigue aunque el centro lo borre.
  content_id uuid,
  content text not null,
  photo uuid,
  reason text not null check (reason in ('offensive', 'sexual', 'harassment', 'impersonation', 'other')),
  details text not null default '' check (char_length(details) <= 500),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((kind = 'person') = (profile_id is not null))
);
create index on public.content_reports (gym_id) where resolved_at is null;
create index on public.content_reports (reporter_id, created_at);
create index on public.content_reports (profile_id);

-- Se mira cada vez, y no al denunciar: a quien denuncian puede pasar a administrar el centro.
create function private.is_platform_report(r public.content_reports) returns boolean
language sql stable security definer set search_path = '' as $$
  select r.kind <> 'person' or (select role = 'admin' from public.profiles where id = r.profile_id);
$$;

create function public.report_content(
  p_gym uuid, p_kind text, p_target uuid, p_reason text, p_details text default ''
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_details text := trim(coalesce(p_details, ''));
  v_report public.content_reports;
begin
  -- De una en una por persona: si no, varias a la vez se saltarían el límite.
  select id into v_me from public.profiles
  where gym_id = p_gym and id in (select private.my_profiles()) for no key update;
  if v_me is null then raise exception 'not_allowed'; end if;

  v_report.kind := p_kind;
  if p_kind = 'person' then
    select id, full_name, photo into v_report.profile_id, v_report.content, v_report.photo
    from public.profiles where id = p_target and gym_id = p_gym and status = 'active' and id <> v_me;
  elsif p_kind = 'announcement' then
    select id, concat_ws(E'\n', title, nullif(body, '')) into v_report.content_id, v_report.content
    from public.announcements where id = p_target and gym_id = p_gym and removed_at is null;
  elsif p_kind = 'workout' then
    select id, concat_ws(E'\n', title, nullif(description, '')) into v_report.content_id, v_report.content
    from public.wods where id = p_target and gym_id = p_gym and published;
  elsif p_kind = 'centre' and v_details <> '' then
    select name into v_report.content from public.gyms where id = p_gym;
  end if;
  if v_report.content is null then raise exception 'nothing_to_report'; end if;

  if p_kind <> 'centre' and exists (
    select 1 from public.content_reports
    where reporter_id = v_me and resolved_at is null and p_target in (profile_id, content_id)
  ) then
    raise exception 'already_reported';
  end if;
  if (select count(*) from public.content_reports where reporter_id = v_me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many_reports';
  end if;

  insert into public.content_reports (gym_id, reporter_id, kind, profile_id, content_id, content, photo, reason, details)
  values (p_gym, v_me, p_kind, v_report.profile_id, v_report.content_id, v_report.content, v_report.photo, p_reason, v_details)
  returning * into v_report;

  -- El aviso no lleva el contenido: se enseñaría en la pantalla bloqueada. No se puede apagar.
  if private.is_platform_report(v_report) then
    perform private.notify(a.profile, 'reports', 'Nueva denuncia en ' || g.name, 'Está en «Centros», por revisar.',
      '/platform', now() + interval '3 days')
    from public.gyms g, (
      select distinct on (p.user_id) p.id as profile
      from public.profiles p join public.gyms o on o.id = p.gym_id and o.active
      where p.user_id in (select user_id from public.platform_admins) and p.status = 'active'
      order by p.user_id, p.id
    ) a
    where g.id = p_gym;
  else
    perform private.notify(p.id, 'reports', 'Nueva denuncia en ' || g.name, 'Está en Gestión, por revisar.',
      '/manage/reports', now() + interval '3 days')
    from public.profiles p join public.gyms g on g.id = p.gym_id
    where p.gym_id = p_gym and p.role = 'admin' and p.status = 'active' and p.id <> v_me;
  end if;
end;
$$;

-- Lo que tiene por revisar la administración de un centro. No dice quién denuncia.
create function public.get_reports(p_gym uuid) returns table (
  id uuid, profile_id uuid, full_name text, photo uuid, content text, changed boolean, reason text, details text, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.profile_id, p.full_name, p.photo, r.content,
    r.content <> p.full_name or r.photo is distinct from p.photo, r.reason, r.details, r.created_at
  from public.content_reports r join public.profiles p on p.id = r.profile_id
  where r.gym_id = p_gym and r.resolved_at is null and private.has_role(p_gym, 'admin')
    and not private.is_platform_report(r)
  order by r.created_at;
$$;

-- Lo que tiene por revisar quien lleva la plataforma, de todos los centros.
create function public.get_platform_reports() returns table (
  id uuid, gym_name text, kind text, content text, reason text, details text, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select r.id, g.name, r.kind, r.content, r.reason, r.details, r.created_at
  from public.content_reports r join public.gyms g on g.id = r.gym_id
  where (select private.is_platform_admin()) and r.resolved_at is null and private.is_platform_report(r)
  order by r.created_at;
$$;

create function public.resolve_report(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.content_reports r set resolved_at = now()
  where r.id = p_id and r.resolved_at is null
    and case when private.is_platform_report(r) then private.is_platform_admin() else private.has_role(r.gym_id, 'admin') end;
  if not found then raise exception 'not_allowed'; end if;
end;
$$;

select cron.schedule('clean-reports', '55 3 * * *', $$
  delete from public.content_reports where resolved_at < now() - interval '6 months';
$$);

-- ---------------------------------------------------------------------------
-- Las listas que ven los socios dicen de quién es cada fila, para poder denunciarla
-- ---------------------------------------------------------------------------

drop function public.get_attendees(uuid);
create function public.get_attendees(p_session uuid) returns table (name text, is_me boolean, photo uuid, profile_id uuid)
language sql stable security definer set search_path = '' as $$
  select private.short_name(p.full_name), p.user_id = auth.uid(), p.photo, p.id
  from public.bookings b join public.profiles p on p.id = b.profile_id
  where private.has_role(private.gym_of_session(p_session), 'athlete') and b.session_id = p_session
    and b.status in ('booked', 'attended', 'no_show')
  order by b.queued_at;
$$;

drop function public.get_ranking(uuid);
create function public.get_ranking(p_wod uuid) returns table (
  "position" int, name text, is_me boolean, score numeric, extra_reps int, rx boolean, photo uuid, profile_id uuid
)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.rx desc,
      case when w.score_type = 'time' then r.score else -r.score end, -r.extra_reps)::int,
    private.short_name(p.full_name), p.user_id = auth.uid(), r.score, r.extra_reps, r.rx, p.photo, p.id
  from public.wod_results r
  join public.wods w on w.id = r.wod_id
  join public.profiles p on p.id = r.profile_id
  where r.wod_id = p_wod and private.has_role(w.gym_id, 'athlete')
    and (w.published or private.has_role(w.gym_id, 'coach'))
  order by 1, 2;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

-- Se lee y se escribe solo con las funciones de arriba.
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;
revoke all on function private.is_platform_report(public.content_reports) from public;
revoke all on function public.report_content(uuid, text, uuid, text, text), public.get_reports(uuid), public.get_platform_reports(),
  public.resolve_report(uuid), public.get_attendees(uuid), public.get_ranking(uuid)
  from public, anon, authenticated;
grant execute on function public.report_content(uuid, text, uuid, text, text), public.get_reports(uuid), public.get_platform_reports(),
  public.resolve_report(uuid), public.get_attendees(uuid), public.get_ranking(uuid)
  to authenticated;
