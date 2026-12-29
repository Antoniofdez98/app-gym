-- Plannings guardados, y buscar socios sin fijarse en las tildes.

-- Los plannings se guardan solos y se van borrando los más antiguos: los que alguien
-- marca con «Guardar» se quedan hasta que los borre.
alter table public.workout_plans add column saved boolean not null default false;
grant update (saved) on public.workout_plans to authenticated;

create or replace function private.trim_workout_plans() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workout_plans where id in (
    select id from public.workout_plans where profile_id = new.profile_id and not saved
    order by created_at desc, id offset 50
  );
  return null;
end;
$$;

create function private.limit_saved_plans() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.workout_plans where profile_id = new.profile_id and saved) >= 100 then
    raise exception 'too_many_saved_plans';
  end if;
  return new;
end;
$$;
create trigger workout_plans_limit_saved before update of saved on public.workout_plans
  for each row when (new.saved and not old.saved) execute function private.limit_saved_plans();
revoke all on function private.limit_saved_plans() from public;

/* Un texto en minúsculas y sin tildes, para buscar «tomas» y encontrar a «Tomás». */
create function private.plain(p_text text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(normalize(p_text, NFD), '[\u0300-\u036f]', '', 'g'));
$$;
revoke all on function private.plain(text) from public;

-- Como estaba, salvo la búsqueda por nombre.
create or replace function public.search_members(
  p_gym uuid, p_filter text default 'active', p_search text default '', p_offset int default 0
) returns table (
  id uuid, full_name text, email text, phone text, role public.member_role, status public.member_status,
  plan_name text, plan_ends_on date, unpaid boolean, total int, photo uuid
)
language sql stable security definer set search_path = '' as $$
  -- Una sola vez, y no por socio: con mil fichas se nota.
  with a as materialized (
    select private.has_role(p_gym, 'coach') as staff, private.has_role(p_gym, 'admin') as admin,
      (now() at time zone private.tz(p_gym))::date as today
  )
  select p.id, p.full_name, case when a.admin then p.email end, case when a.admin then p.phone end,
    p.role, p.status, case when a.admin then m.plan_name end, case when a.admin then m.ends_on end,
    a.admin and exists (select 1 from public.memberships u
      where u.profile_id = p.id and not u.paid and private.is_owed(u)),
    count(*) over ()::int, p.photo
  from public.profiles p
  cross join a
  left join lateral (
    select c.plan_name, c.ends_on from public.memberships c
    where c.profile_id = p.id
      and a.today between c.starts_on and c.ends_on
    order by c.ends_on desc limit 1
  ) m on true
  where p.gym_id = p_gym and a.staff and (a.admin or p_filter = 'active')
    and case p_filter
      when 'none' then p.status = 'active' and p.role = 'athlete' and m.ends_on is null
      else p.status::text = p_filter end
    and (strpos(private.plain(p.full_name), private.plain(trim(p_search))) > 0
      or (a.admin and strpos(lower(p.email), lower(trim(p_search))) > 0))
  order by lower(p.full_name), p.id
  limit 50 offset greatest(p_offset, 0);
$$;
