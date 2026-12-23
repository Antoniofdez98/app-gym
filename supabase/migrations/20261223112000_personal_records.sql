-- Marcas personales: el RM de un ejercicio, el tiempo en «Fran» o en 5 km.
--
-- El catálogo de ejercicios está en la app (`src/lib/records.ts`); aquí solo se guarda cada marca. Son
-- privadas: no las ve ni el gimnasio.

create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  exercise text not null check (exercise ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(exercise) <= 40),
  score_type public.score_type not null check (score_type <> 'none'),
  score numeric(8, 2) not null check (score > 0),            -- segundos, rondas, reps o kg
  extra_reps int not null default 0 check (extra_reps between 0 and 9999),
  -- Con cuántas repeticiones se movió el peso: 1 es el RM.
  reps int check (reps between 1 and 20),
  rx boolean not null default true,
  day date not null check (day >= '1990-01-01'),
  created_at timestamptz not null default clock_timestamp(),
  check ((score_type = 'weight') = (reps is not null)),
  check (score_type = 'rounds_reps' or extra_reps = 0)
);
create index on public.personal_records (profile_id, exercise, day);

create function private.limit_records() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.personal_records where profile_id = new.profile_id) >= 1000 then
    raise exception 'too_many_records';
  end if;
  return new;
end;
$$;
create trigger personal_records_limit before insert on public.personal_records
  for each row execute function private.limit_records();

revoke all on function private.limit_records() from public;
revoke all on public.personal_records from anon, authenticated;
grant select, delete, insert (profile_id, exercise, score_type, score, extra_reps, reps, rx, day)
  on public.personal_records to authenticated;

alter table public.personal_records enable row level security;
create policy "propias" on public.personal_records for all to authenticated
  using (profile_id in (select private.my_profiles()))
  with check (profile_id in (select private.my_profiles()));
