-- El panel de quien lleva la plataforma: si la app funciona, qué falla, cuánto se usa y la documentación.
--
--   * Solo cifras. Llevar la plataforma sigue sin dar acceso a los datos de los socios.
--   * Cada 10 minutos, el servidor pide la web y apunta si responde. Si falta alguna de esas
--     comprobaciones, quien estaba parado era el servidor.
--   * La app apunta sus fallos con `report_error`, sin decir de quién son.
--   * Los documentos los sube `npm run docs:publish`; la app solo los lee.

-- ---------------------------------------------------------------------------
-- Si la web responde
-- ---------------------------------------------------------------------------

-- La dirección que se vigila. Sin ella no se comprueba nada, como en local.
create table private.monitor (
  one boolean primary key default true check (one),
  web_url text not null check (web_url ~ '^https?://')
);

create table private.web_checks (
  at timestamptz primary key default now(),
  request_id bigint,  -- petición de pg_net en curso
  ok boolean,
  detail text
);

create function private.read_web_checks() returns void
language sql security definer set search_path = '' as $$
  update private.web_checks c set request_id = null,
    ok = coalesce(r.status_code between 200 and 299, false),
    detail = coalesce(left(r.error_msg, 200), 'HTTP ' || r.status_code, 'Sin respuesta')
  from private.web_checks w left join net._http_response r on r.id = w.request_id
  where c.at = w.at and w.request_id is not null and (r.id is not null or w.at < now() - interval '2 minutes');
$$;

create function private.check_web() returns void
language sql security definer set search_path = '' as $$
  select private.read_web_checks();
  insert into private.web_checks (request_id)
  select net.http_get(url => web_url, timeout_milliseconds => 15000) from private.monitor;
$$;

select cron.schedule('check-web', '*/10 * * * *', 'select private.check_web()');

-- ---------------------------------------------------------------------------
-- Fallos de la app
-- ---------------------------------------------------------------------------

create table private.app_errors (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  screen text not null,
  platform text not null check (platform in ('web', 'android', 'ios')),
  version text not null,
  times int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  unique (message, screen, platform, version)
);

-- Un mensaje puede llevar dentro algún dato: se quitan enlaces, correos, identificadores y teléfonos.
create function private.scrub(p_text text) returns text
language sql immutable set search_path = '' as $$
  select left(regexp_replace(regexp_replace(regexp_replace(regexp_replace(p_text,
    'https?://\S+', '(enlace)', 'gi'),
    '[^\s@"''<>(),:;]+@[^\s@"''<>(),:;]+', '(correo)', 'g'),
    '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '(id)', 'gi'),
    '\+?\d(?:[ .-]?\d){6,}', '(número)', 'g'), 300);
$$;

create function public.report_error(p_message text, p_screen text, p_platform text, p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_message text := private.scrub(coalesce(nullif(trim(p_message), ''), 'Sin mensaje'));
begin
  if auth.uid() is null or not private.session_alive() then raise exception 'not_allowed'; end if;
  update private.app_errors set times = times + 1, last_at = now()
  where message = v_message and screen = left(p_screen, 100) and platform = p_platform and version = left(p_version, 40);
  -- Como mucho 100 fallos distintos al día: nadie puede llenar la tabla.
  if found or (select count(*) >= 100 from private.app_errors where first_at > now() - interval '1 day') then return; end if;
  insert into private.app_errors (message, screen, platform, version)
  values (v_message, left(p_screen, 100), p_platform, left(p_version, 40))
  on conflict (message, screen, platform, version) do update set times = private.app_errors.times + 1, last_at = now();
end;
$$;

create function public.clear_error(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  delete from private.app_errors where id = p_id;
end;
$$;

select cron.schedule('clean-monitor', '45 3 * * *', $$
  delete from private.web_checks where at < now() - interval '30 days';
  delete from private.app_errors where last_at < now() - interval '30 days';
$$);

-- ---------------------------------------------------------------------------
-- El estado
-- ---------------------------------------------------------------------------

create function public.platform_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  perform private.read_web_checks();
  return jsonb_build_object(
    'web', (select jsonb_build_object('at', at, 'ok', ok, 'detail', detail)
      from private.web_checks where ok is not null order by at desc limit 1),
    -- Las comprobaciones que tocaban cada día, las que se hicieron y las que fueron bien.
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'expected', d.expected, 'done', d.done, 'ok', d.ok) order by d.day), '[]')
      from (
        select s.day::date as day,
          greatest(1, ceil(extract(epoch from
            least(now(), (s.day + interval '1 day') at time zone 'Europe/Madrid')
            - greatest(f.first, s.day at time zone 'Europe/Madrid')) / 600))::int as expected,
          count(c.at)::int as done, count(c.at) filter (where c.ok is not false)::int as ok
        from (select min(at) as first from private.web_checks where at > now() - interval '14 days') f
        cross join lateral generate_series((f.first at time zone 'Europe/Madrid')::date::timestamp,
          (now() at time zone 'Europe/Madrid')::date::timestamp, interval '1 day') s (day)
        left join private.web_checks c on c.at >= f.first and (c.at at time zone 'Europe/Madrid')::date = s.day::date
        group by s.day, f.first
      ) d),
    'errors', (select coalesce(jsonb_agg(to_jsonb(e) order by e.last_at desc), '[]')
      from (select * from private.app_errors order by last_at desc limit 50) e),
    -- Las tareas programadas que han fallado en la última semana.
    'jobs', (select coalesce(jsonb_agg(to_jsonb(j) order by j.last_at desc), '[]') from (
      select b.jobname as name, count(*) filter (where r.status = 'failed')::int as failed,
        max(r.start_time) filter (where r.status = 'failed') as last_at,
        (array_agg(r.status order by r.start_time desc))[1] = 'failed' as failing,
        private.scrub((array_agg(r.return_message order by r.start_time desc) filter (where r.status = 'failed'))[1]) as message
      from cron.job b join cron.job_run_details r on r.jobid = b.jobid
      where r.start_time > now() - interval '7 days' and r.status in ('failed', 'succeeded')
      group by b.jobname having count(*) filter (where r.status = 'failed') > 0) j),
    'push', jsonb_build_object(
      'devices', (select count(*) from private.push_devices),
      'waiting', (select count(*) from private.push_queue),
      -- Los que Expo no aceptó a la primera y hay que volver a mandar.
      'retrying', (select count(*) from private.push_queue where sent_at is not null and request_id is null)),
    'accounts', (select jsonb_build_object('total', count(*), 'week', count(*) filter (where created_at > now() - interval '7 days'),
      'unconfirmed', count(*) filter (where email_confirmed_at is null)) from auth.users),
    'database', jsonb_build_object(
      'bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
      'migration', (select max(version) from supabase_migrations.schema_migrations)));
end;
$$;

-- Cuánto usa la app cada gimnasio. Una visita es tener plaza en una clase ya empezada, como en `private.absences`.
create function public.platform_usage() returns table (
  gym_id uuid, name text, active boolean, members int, pending int, new_members int, training int,
  classes_ahead int, results int, last_activity timestamptz, weeks int[]
)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.active, m.members, m.pending, m.new_members, b.training,
    (select count(*)::int from public.class_sessions s where s.gym_id = g.id and s.cancelled_at is null
      and s.starts_at between now() and now() + interval '7 days'),
    (select count(*)::int from public.wod_results r join public.wods w on w.id = r.wod_id
      where w.gym_id = g.id and w.day > current_date - 7),
    b.last_activity, b.weeks
  from public.gyms g
  cross join lateral (
    select count(*) filter (where p.status = 'active')::int as members,
      count(*) filter (where p.status = 'pending')::int as pending,
      count(*) filter (where p.status = 'active' and p.created_at > now() - interval '30 days')::int as new_members
    from public.profiles p where p.gym_id = g.id
  ) m
  cross join lateral (
    select count(distinct k.profile_id) filter (where k.went and k.ago = 0)::int as training,
      max(k.queued_at) as last_activity,
      -- Las visitas de las últimas ocho semanas, de la más antigua a los últimos siete días.
      array(select count(*) filter (where x.n is not null)::int
        from generate_series(7, 0, -1) w (ago)
        left join lateral (select 1 as n from public.class_sessions s join public.bookings r on r.session_id = s.id
          where s.gym_id = g.id and r.status in ('booked', 'attended')
            and s.starts_at <= now() - w.ago * interval '7 days' and s.starts_at > now() - (w.ago + 1) * interval '7 days') x on true
        group by w.ago order by w.ago desc) as weeks
    from (
      select r.profile_id, r.queued_at, r.status in ('booked', 'attended') and s.starts_at <= now() as went,
        floor(extract(epoch from now() - s.starts_at) / 604800)::int as ago
      from public.class_sessions s join public.bookings r on r.session_id = s.id
      where s.gym_id = g.id
    ) k
  ) b
  where private.is_platform_admin()
  order by g.active desc, g.name;
$$;

-- ---------------------------------------------------------------------------
-- La documentación
-- ---------------------------------------------------------------------------

-- Cada documento es una página completa, con sus imágenes dentro.
create table public.platform_docs (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  section text not null,
  title text not null,
  description text not null default '',
  position int not null,
  html text not null,
  hash text not null,
  updated_at timestamptz not null default now()
);

-- Los documentos grandes llegan en trozos, y se juntan cuando están todos: nadie ve uno a medias.
create table private.platform_doc_parts (
  slug text not null,
  n int not null,
  part text not null,
  primary key (slug, n)
);

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.platform_docs from anon, authenticated;
alter table public.platform_docs enable row level security;
grant select on public.platform_docs to authenticated;
create policy "leer" on public.platform_docs for select to authenticated using ((select public.is_platform_admin()));

revoke all on private.monitor, private.web_checks, private.app_errors, private.platform_doc_parts from public, anon, authenticated;
revoke all on function private.read_web_checks(), private.check_web(), private.scrub(text) from public;
revoke all on function public.report_error(text, text, text, text), public.clear_error(uuid),
  public.platform_status(), public.platform_usage() from public, anon;
grant execute on function public.report_error(text, text, text, text), public.clear_error(uuid),
  public.platform_status(), public.platform_usage() to authenticated;
