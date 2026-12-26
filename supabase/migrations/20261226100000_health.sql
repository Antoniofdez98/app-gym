-- Avisar cuando algo falla, sin que nadie tenga que abrir el panel.
--
--   * Una tarea de GitHub pregunta cada 15 minutos con `platform_ok`. Está fuera del servidor: si se
--     para entero, también se entera.
--   * La respuesta es sí o no, porque la puede pedir cualquiera. El motivo solo se ve en el panel.

-- Lo mismo que el panel marca en rojo (`problems`, en `src/lib/platform.ts`).
create function public.platform_ok() returns boolean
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

  -- La copia es diaria, y GitHub a veces la empieza con horas de retraso.
  return not coalesce((select max(at) < now() - interval '36 hours' from private.backups), false);
end;
$$;
revoke all on function public.platform_ok() from public, anon, authenticated;
grant execute on function public.platform_ok() to anon, authenticated;

-- La copia ya no se prepara aquí entera: la Edge Function `backup` la lee fila a fila.
drop function public.backup_dump();
