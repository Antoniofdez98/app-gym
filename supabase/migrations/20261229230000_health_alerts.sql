-- Avisar por correo en cuanto algo falla, sin esperar a la tarea de GitHub, que a veces tarda horas.
--
--   * Cada 10 minutos, tres después de pedir la web, el servidor mira lo mismo que `platform_ok`. Si hay
--     un fallo del que no ha avisado, escribe a quien lleva la plataforma; cuando deja de fallar, también.
--   * Qué se manda, a quién y cuántas veces se decide aquí. La Edge Function `health-alert` solo recoge lo
--     pendiente y lo entrega: quien la llame desde fuera no consigue nada.
--   * Como mucho 8 avisos al día: salen del mismo cupo de Resend que los correos de las cuentas.
--   * Si es el servidor entero el que no contesta, no puede escribir: para eso sigue la tarea de GitHub.

-- ---------------------------------------------------------------------------
-- Qué se ha avisado
-- ---------------------------------------------------------------------------

-- La dirección de la función que manda los correos. Sin ella no se avisa por correo, como en local.
alter table private.monitor add column alert_url text check (alert_url ~ '^https?://');

-- Los correos: `down` avisa de fallos, `up` de que han dejado de fallar y `test` es la prueba del panel.
create table private.alerts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('down', 'up', 'test')),
  -- De lo que habla el correo y, aparte, lo que ya se había avisado y sigue sin arreglar.
  problems text[] not null default '{}',
  still text[] not null default '{}',
  -- El último que cabe ese día: el correo lo dice.
  last boolean not null default false,
  created_at timestamptz not null default now(),
  -- Cuándo lo recogió la función, las veces que Resend lo ha rechazado y cuándo salió.
  taken_at timestamptz,
  tries int not null default 0,
  sent_at timestamptz
);

-- Los fallos de los que ya se ha avisado, para no repetirlos.
create table private.alert_state (
  problem text primary key,
  -- Desde cuándo no falla. Null: sigue fallando.
  ok_since timestamptz
);

-- ---------------------------------------------------------------------------
-- Qué falla
-- ---------------------------------------------------------------------------

-- Lo que el panel marca en rojo (`problems`, en `src/lib/platform.ts`), con un nombre por fallo.
create function private.health_problems() returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  v_found text[] := '{}';
begin
  if exists (select 1 from private.monitor) then
    -- Ya nadie comprueba la web: las tareas del servidor están paradas.
    if not exists (select 1 from private.web_checks where at > now() - interval '25 minutes') then
      v_found := array_append(v_found, 'checks');
    -- La web no responde dos veces seguidas.
    elsif (select count(*) = 2 and bool_and(not ok) from (
      select ok from private.web_checks where ok is not null order by at desc limit 2) w) then
      v_found := array_append(v_found, 'web');
    end if;
  end if;

  -- La última vez que se hizo una tarea programada, falló.
  if exists (
    select 1 from cron.job j cross join lateral (
      select r.status from cron.job_run_details r
      where r.jobid = j.jobid and r.start_time > now() - interval '7 days' and r.status in ('failed', 'succeeded')
      order by r.start_time desc limit 1) r
    where j.active and r.status = 'failed'
  ) then v_found := array_append(v_found, 'jobs'); end if;

  -- Un cobro se ha quedado a medias.
  if (select late + stale > 0 from private.payment_health()) then v_found := array_append(v_found, 'payments'); end if;

  -- La copia es diaria, y GitHub a veces la empieza con horas de retraso.
  if (select max(at) < now() - interval '36 hours' from private.backups) then v_found := array_append(v_found, 'backup'); end if;

  -- Un correo de aviso que no consigue salir. De esto solo puede avisar GitHub.
  if exists (select 1 from private.alerts where sent_at is null
    and created_at < now() - interval '30 minutes' and created_at > now() - interval '24 hours') then
    v_found := array_append(v_found, 'alerts');
  end if;
  return v_found;
end;
$$;

-- Lo que pregunta la tarea de GitHub. Contesta solo sí o no, porque es pública.
create or replace function public.platform_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.health_problems() = '{}';
$$;

-- ---------------------------------------------------------------------------
-- Avisar
-- ---------------------------------------------------------------------------

-- Pide a la función que mande lo pendiente. No le dice nada más: lo recoge ella con `take_alerts`.
create function private.send_alerts() returns void
language sql security definer set search_path = '' as $$
  select net.http_post(url => m.alert_url, body => '{}'::jsonb, timeout_milliseconds => 15000)
  from private.monitor m
  where m.alert_url is not null and exists (
    select 1 from private.alerts where sent_at is null and created_at > now() - interval '24 hours');
$$;

create function private.watch_health() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_failing text[];
  v_new text[];
  v_fixed text[];
  -- Los avisos que caben todavía en estas 24 horas.
  v_left int;
begin
  -- Sin avisos tampoco se recuerda lo avisado: al activarlos se empieza de cero.
  if not exists (select 1 from private.monitor where alert_url is not null) then
    delete from private.alert_state;
    return;
  end if;
  -- De una en una: dos a la vez avisarían dos veces de lo mismo.
  perform pg_advisory_xact_lock(hashtextextended('alerts', 0));
  perform private.read_web_checks();
  -- De un correo que no sale no se avisa con otro correo.
  v_failing := array_remove(private.health_problems(), 'alerts');
  -- Para avisar hacen falta dos fallos seguidos de la web; para darla por arreglada, que la última
  -- comprobación haya ido bien. Así una web que va y viene no manda un correo cada vez.
  if exists (select 1 from private.alert_state where problem = 'web') and not coalesce((
    select ok from private.web_checks where ok is not null order by at desc limit 1), true) then
    v_failing := array_append(array_remove(v_failing, 'web'), 'web');
  end if;
  update private.alert_state
  set ok_since = case when problem = any (v_failing) then null else coalesce(ok_since, now()) end;

  v_left := 8 - (select count(*) from private.alerts where kind <> 'test' and created_at > now() - interval '24 hours');

  -- Lo que falla y aún no se ha dicho. Si hoy no caben más correos, se dirá cuando quepan.
  v_new := array(select p from unnest(v_failing) p
    where not exists (select 1 from private.alert_state where problem = p) order by p);
  if v_new <> '{}' and v_left > 0 then
    insert into private.alerts (kind, problems, still, last)
    values ('down', v_new, array(select problem from private.alert_state where ok_since is null order by problem), v_left = 1);
    insert into private.alert_state (problem) select unnest(v_new);
    v_left := v_left - 1;
  end if;

  -- Lo que se avisó y lleva dos comprobaciones seguidas sin fallar.
  v_fixed := array(select problem from private.alert_state where ok_since <= now() - interval '9 minutes' order by problem);
  if v_fixed <> '{}' and v_left > 0 then
    delete from private.alert_state where problem = any (v_fixed);
    insert into private.alerts (kind, problems, still, last)
    values ('up', v_fixed, array(select problem from private.alert_state order by problem), v_left = 1);
  end if;

  perform private.send_alerts();
end;
$$;

select cron.schedule('watch-health', '3-59/10 * * * *', 'select private.watch_health()');

-- Lo que la función tiene que mandar ahora, y a quién: a quien lleva la plataforma, en el correo con el
-- que entra. Lo que nadie confirma en cinco minutos se vuelve a ofrecer.
create function public.take_alerts() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_to jsonb;
  v_alerts jsonb;
begin
  select coalesce(jsonb_agg(u.email order by u.email), '[]') into v_to
  from public.platform_admins a join auth.users u on u.id = a.user_id
  where u.email is not null and u.email_confirmed_at is not null;
  if v_to = '[]' then return jsonb_build_object('to', v_to, 'alerts', '[]'::jsonb); end if;

  with taken as (
    update private.alerts a set taken_at = now()
    where a.id in (
      select id from private.alerts
      where sent_at is null and created_at > now() - interval '24 hours'
        and (taken_at is null or taken_at < now() - interval '5 minutes')
      order by id limit 10 for update skip locked)
    returning a.id, a.kind, a.problems, a.still, a.last, a.tries, a.created_at)
  select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') into v_alerts from taken t;
  return jsonb_build_object('to', v_to, 'alerts', v_alerts);
end;
$$;

-- Lo que pasó con un aviso: salió, o Resend lo rechazó y se probará otra vez.
create function public.alert_result(p_id bigint, p_sent boolean) returns void
language sql security definer set search_path = '' as $$
  update private.alerts
  set sent_at = case when p_sent then now() end,
    taken_at = case when p_sent then taken_at end,
    tries = tries + case when p_sent then 0 else 1 end
  where id = p_id and sent_at is null;
$$;

-- El botón del panel: un correo de prueba, por el mismo camino que los de verdad.
create function public.test_alert() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not_allowed'; end if;
  if not exists (select 1 from private.monitor where alert_url is not null) then raise exception 'email_unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended('alerts', 0));
  if (select count(*) from private.alerts where kind = 'test' and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'alert_limit';
  end if;
  insert into private.alerts (kind) values ('test');
  perform private.send_alerts();
end;
$$;

-- Cada noche se borra también lo que ya no hace falta de los avisos.
select cron.schedule('clean-monitor', '45 3 * * *', $$
  delete from private.web_checks where at < now() - interval '30 days';
  delete from private.app_errors where last_at < now() - interval '30 days';
  delete from private.alerts where created_at < now() - interval '30 days';
$$);

-- ---------------------------------------------------------------------------
-- El panel y la copia
-- ---------------------------------------------------------------------------

-- Son datos de paso: no van en la copia de seguridad.
create or replace function private.backup_tables() returns setof regclass
language sql stable set search_path = '' as $$
  select c.oid::regclass
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and (
    n.nspname = 'public' and c.relname <> 'platform_docs'  -- se vuelve a subir con `docs:publish`
    or n.nspname = 'private' and c.relname not in (
      'platform_doc_parts', 'web_checks', 'app_errors', 'failed_codes', 'push_queue', 'push_receipts', 'backups',
      'invite_emails', 'alerts', 'alert_state')
    or n.nspname = 'auth' and c.relname in ('users', 'identities'))
  order by n.nspname, c.relname;
$$;

-- El estado de la plataforma, ahora con los correos de aviso.
create or replace function public.platform_status() returns jsonb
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
    'payments', (select to_jsonb(h) from private.payment_health() h),
    -- Los correos de aviso: si están activados, el último que salió y los que esperan.
    'alerts', jsonb_build_object(
      'on', exists (select 1 from private.monitor where alert_url is not null),
      'last_at', (select max(sent_at) from private.alerts),
      'waiting', (select count(*) from private.alerts where sent_at is null and created_at > now() - interval '24 hours'),
      'stuck', (select count(*) from private.alerts where sent_at is null
        and created_at > now() - interval '24 hours' and created_at < now() - interval '30 minutes')),
    'backup', (select jsonb_build_object('at', at, 'bytes', bytes) from private.backups order by at desc limit 1),
    'database', jsonb_build_object(
      'bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
      'migration', (select max(version) from supabase_migrations.schema_migrations)));
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on private.alerts, private.alert_state from public, anon, authenticated;
revoke all on function private.health_problems(), private.send_alerts(), private.watch_health() from public;
revoke all on function public.take_alerts(), public.alert_result(bigint, boolean), public.test_alert()
  from public, anon, authenticated;
-- Solo la función, con la clave secreta.
grant execute on function public.take_alerts(), public.alert_result(bigint, boolean) to service_role;
grant execute on function public.test_alert() to authenticated;
