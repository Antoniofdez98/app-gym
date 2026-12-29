-- Avisar cuando un cobro se queda a medias.
--
--   * El estado de los cobros llega con los avisos de Stripe. Si uno no llega, o la función que los
--     recibe falla durante días, aquí se queda lo último que se supo: una cuota que Stripe ya ha
--     renovado o cerrado y sigue igual, o un pago «en curso» que ya acabó, bien o mal.
--   * Se nota por lo que deja, sin preguntar a Stripe. El panel lo enseña en rojo y `platform_ok`
--     lo cuenta, así que también llega el correo. Solo cifras: ni de quién son ni de qué centro.

-- Desde cuándo está un cobro en su estado. `created_at` no sirve: uno que falla y Stripe reintenta
-- vuelve a estar en curso.
alter table public.payments add column status_at timestamptz not null default now();
update public.payments set status_at = created_at;

create function private.stamp_payment_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then new.status_at := now(); end if;
  return new;
end;
$$;
create trigger payments_status_at before update of status on public.payments
  for each row execute function private.stamp_payment_status();
create index on public.payments (status_at) where status = 'processing';

-- Desde cuándo tiene el gimnasio la cuenta de ahora. De lo que cobraba con una anterior ya no llegan
-- avisos: si la desconectó con una domiciliación en curso, ese pago se queda así y no es un aviso perdido.
alter table public.gym_payment_accounts add column connected_at timestamptz not null default now();
update public.gym_payment_accounts set connected_at = '-infinity';

-- Los cobros, en cifras: gimnasios que cobran en la app, cuotas vivas, pagos sin confirmar y lo que
-- se ha quedado a medias.
--   * `late`: cuotas vivas que tenían que haberse renovado o cerrado. Stripe lo hace el día que toca
--     y avisa en minutos; con más de un día de retraso, el aviso no ha llegado.
--   * `stale`: pagos sin confirmar desde hace demasiado. Una domiciliación tarda hasta seis días
--     hábiles, que con festivos no pasan de trece naturales.
create function private.payment_health(out gyms int, out subscriptions int, out processing int, out late int, out stale int)
language sql stable security definer set search_path = '' as $$
  with pending as (
    select p.status_at from public.payments p join public.gym_payment_accounts a on a.gym_id = p.gym_id
    where p.status = 'processing' and p.created_at >= a.connected_at
  ), live as (
    select s.renews_on, (now() at time zone g.timezone)::date as today
    from public.subscriptions s join public.gyms g on g.id = s.gym_id where private.is_live(s.status)
  )
  select (select count(*)::int from public.gyms where online_payments),
    (select count(*)::int from live), (select count(*)::int from pending),
    (select count(*)::int from live where renews_on < today - 1),
    (select count(*)::int from pending where status_at < now() - interval '15 days');
$$;
revoke all on function private.stamp_payment_status(), private.payment_health() from public;

-- El estado de la plataforma, ahora con los cobros.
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
    'backup', (select jsonb_build_object('at', at, 'bytes', bytes) from private.backups order by at desc limit 1),
    'database', jsonb_build_object(
      'bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
      'migration', (select max(version) from supabase_migrations.schema_migrations)));
end;
$$;

-- Lo mismo que el panel marca en rojo (`problems`, en `src/lib/platform.ts`).
create or replace function public.platform_ok() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_monitor boolean := exists (select 1 from private.monitor);
begin
  -- La web no responde dos veces seguidas, o ya no se comprueba.
  if v_monitor and (
    not exists (select 1 from private.web_checks where at > now() - interval '25 minutes')
    or (select count(*) = 2 and bool_and(not ok) from (
      select ok from private.web_checks where ok is not null order by at desc limit 2) w)
  ) then return false; end if;

  -- La última vez que se hizo una tarea programada, falló.
  if exists (
    select 1 from cron.job j cross join lateral (
      select r.status from cron.job_run_details r
      where r.jobid = j.jobid and r.start_time > now() - interval '7 days' and r.status in ('failed', 'succeeded')
      order by r.start_time desc limit 1) r
    where j.active and r.status = 'failed'
  ) then return false; end if;

  -- Un cobro se ha quedado a medias.
  if (select late + stale > 0 from private.payment_health()) then return false; end if;

  -- La copia es diaria, y GitHub a veces la empieza con horas de retraso.
  return not coalesce((select max(at) < now() - interval '36 hours' from private.backups), false);
end;
$$;
