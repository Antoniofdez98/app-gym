-- Copias de seguridad fuera del servidor.
--
--   * Una tarea de GitHub, en un repositorio privado, pide la copia cada día a la Edge Function
--     `backup`, la cifra y la guarda. Aquí solo se apunta cuándo se hizo.
--   * Una tabla nueva entra en la copia sin hacer nada. Lo que se queda fuera está en `private.backup_tables`.
--   * Se restaura con `scripts/restore.sql`, sobre un proyecto con las mismas migraciones.

create table private.backups (
  at timestamptz primary key default now(),
  bytes bigint not null check (bytes > 0)
);

create function private.backup_tables() returns setof regclass
language sql stable set search_path = '' as $$
  select c.oid::regclass
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and (
    n.nspname = 'public' and c.relname <> 'platform_docs'  -- se vuelve a subir con `docs:publish`
    or n.nspname = 'private' and c.relname not in (
      'platform_doc_parts', 'web_checks', 'app_errors', 'failed_codes', 'push_queue', 'push_receipts', 'backups')
    or n.nspname = 'auth' and c.relname in ('users', 'identities'))
  order by n.nspname, c.relname;
$$;

-- Una línea por fila, en JSON. Delante de cada tabla va su nombre y, al final, el recuento: si falta,
-- la copia está cortada. Es una sola consulta, así que todas las tablas son del mismo instante.
create function public.backup_dump() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_table regclass;
  v_columns text;
  v_rows text;
  v_count bigint;
  v_total bigint := 0;
  v_parts text[] := '{}';
begin
  for v_table in select private.backup_tables() loop
    select string_agg(format('%I', attname), ', ' order by attnum) into v_columns from pg_catalog.pg_attribute
    where attrelid = v_table and attnum > 0 and not attisdropped and attgenerated = '';
    execute format('select count(*), string_agg(row_to_json(t)::text, E''\n'') from (select %s from %s) t', v_columns, v_table)
      into v_count, v_rows;
    v_parts := v_parts || json_build_object('table', v_table::text, 'rows', v_count)::text;
    if v_count > 0 then v_parts := v_parts || v_rows; end if;
    v_total := v_total + v_count;
  end loop;
  return array_to_string(v_parts || json_build_object('end', now(), 'rows', v_total,
    'migration', (select max(version) from supabase_migrations.schema_migrations))::text, E'\n') || E'\n';
end;
$$;

create function public.backup_done(p_bytes bigint) returns void
language sql security definer set search_path = '' as $$
  insert into private.backups (bytes) values (p_bytes);
  delete from private.backups where at < now() - interval '90 days';
$$;

revoke execute on function private.backup_tables(), public.backup_dump(), public.backup_done(bigint) from public, anon, authenticated;
grant execute on function public.backup_dump(), public.backup_done(bigint) to service_role;

-- El estado de la plataforma, ahora con la última copia.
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
    'backup', (select jsonb_build_object('at', at, 'bytes', bytes) from private.backups order by at desc limit 1),
    'database', jsonb_build_object(
      'bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
      'migration', (select max(version) from supabase_migrations.schema_migrations)));
end;
$$;
