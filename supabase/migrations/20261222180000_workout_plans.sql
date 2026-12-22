-- Plannings de entrenamiento. Los genera la app (`src/lib/planner/`) y aquí solo se guardan.
--
-- Son privados de quien los crea. Para enseñarlos al box, el personal los publica como WOD,
-- que ya tiene sus propias reglas.

create table public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  options jsonb not null check (jsonb_typeof(options) = 'object' and octet_length(options::text) <= 2000),
  sessions jsonb not null check (jsonb_typeof(sessions) = 'array' and octet_length(sessions::text) <= 60000),
  created_at timestamptz not null default clock_timestamp()
);
create index on public.workout_plans (profile_id, created_at desc);

-- Cada generación se guarda sola, así que se conservan solo las 50 últimas de cada persona.
create function private.trim_workout_plans() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workout_plans where id in (
    select id from public.workout_plans where profile_id = new.profile_id
    order by created_at desc, id offset 50
  );
  return null;
end;
$$;
create trigger workout_plans_trim after insert on public.workout_plans
  for each row execute function private.trim_workout_plans();

revoke all on function private.trim_workout_plans() from public;
revoke all on public.workout_plans from anon, authenticated;
grant select, delete, insert (profile_id, options, sessions), update (sessions)
  on public.workout_plans to authenticated;

alter table public.workout_plans enable row level security;
create policy "propios" on public.workout_plans for all to authenticated
  using (profile_id in (select private.my_profiles()))
  with check (profile_id in (select private.my_profiles()));
