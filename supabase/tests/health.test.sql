begin;
select plan(9);

delete from private.monitor;
delete from private.web_checks;
delete from private.backups;
delete from cron.job_run_details;

set local role anon;
select ok(public.platform_ok(), 'sin nada que vigilar, todo va bien, y se puede preguntar sin cuenta');
reset role;

insert into private.monitor (web_url) values ('https://demo.test');
select ok(not public.platform_ok(), 'si nadie comprueba la web, avisa');
insert into private.web_checks (at, ok) values (now() - interval '20 minutes', true), (now() - interval '10 minutes', false);
select ok(public.platform_ok(), 'un fallo suelto de la web no es para avisar');
insert into private.web_checks (at, ok) values (now(), false);
select ok(not public.platform_ok(), 'dos seguidos, sí');
update private.web_checks set ok = true;

insert into private.backups (at, bytes) values (now() - interval '60 hours', 1), (now() - interval '20 hours', 1);
select ok(public.platform_ok(), 'la última copia es reciente');
delete from private.backups where at > now() - interval '30 hours';
select ok(not public.platform_ok(), 'hace demasiado de la última copia');
delete from private.backups;

insert into cron.job_run_details (jobid, runid, status, start_time)
select jobid, 1000001, 'failed', now() - interval '2 minutes' from cron.job where jobname = 'push';
select ok(not public.platform_ok(), 'una tarea ha fallado');
insert into cron.job_run_details (jobid, runid, status, start_time)
select jobid, 1000002, 'succeeded', now() from cron.job where jobname = 'push';
select ok(public.platform_ok(), 'la tarea ya funciona');

select hasnt_function('public', 'backup_dump', 'nadie prepara la copia entera en memoria');

select * from finish();
rollback;
