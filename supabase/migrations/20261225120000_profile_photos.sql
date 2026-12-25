-- La foto de perfil. Es opcional, y cada ficha tiene la suya: en otro centro no sale.

-- La imagen va aparte, como los logos. `photo` cambia con cada foto, así que la app descarga cada una
-- una sola vez. Quien tiene ese identificador lo ha recibido de una lista que podía ver.
alter table public.profiles add column photo uuid;
comment on column public.profiles.photo is 'Null: sin foto. Se pone con `set_photo`.';

-- Solo JPEG y de 512 píxeles de lado como mucho: lo dice su primer bloque SOF, que hay que buscar.
create function private.is_photo(p_image text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  v_data bytea;
  v_pos int := 2;
  v_kind int;
begin
  if char_length(p_image) > 40000 or p_image !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]{40,}={0,2}$' then
    return false;
  end if;
  v_data := decode(substr(p_image, 24), 'base64');
  while v_pos + 9 <= length(v_data) loop
    v_kind := get_byte(v_data, v_pos + 1);
    if get_byte(v_data, v_pos) <> 255 or v_kind not between 192 and 254 or v_kind = 218 then return false; end if;
    if v_kind between 192 and 207 and v_kind not in (196, 200, 204) then
      return (get_byte(v_data, v_pos + 5) << 8) + get_byte(v_data, v_pos + 6) between 1 and 512
        and (get_byte(v_data, v_pos + 7) << 8) + get_byte(v_data, v_pos + 8) between 1 and 512;
    end if;
    v_pos := v_pos + 2 + (get_byte(v_data, v_pos + 2) << 8) + get_byte(v_data, v_pos + 3);
  end loop;
  return false;
exception when invalid_parameter_value then
  return false; -- base64 mal cortado
end;
$$;

create table public.profile_photos (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  image text not null check (private.is_photo(image))
);

-- Cada persona pone la suya. Con `p_image` null se quita, y eso también puede hacerlo la administración.
create function public.set_photo(p_profile uuid, p_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not (p_profile in (select private.my_profiles())
    or p_image is null and private.has_role(private.gym_of_profile(p_profile), 'admin')) then
    raise exception 'not_allowed';
  end if;
  if p_image is not null and private.is_photo(p_image) is not true then raise exception 'invalid_photo'; end if;
  perform 1 from public.profiles where id = p_profile for update;
  delete from public.profile_photos where profile_id = p_profile;
  if p_image is not null then
    insert into public.profile_photos (profile_id, image) values (p_profile, p_image) returning id into v_id;
  end if;
  update public.profiles set photo = v_id where id = p_profile;
end;
$$;

-- Las fotos de una lista. Hay que pedirlas por su identificador: así nadie se baja las de todo el centro.
create function public.get_photos(p_ids uuid[]) returns table (id uuid, image text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.image from public.profile_photos f join public.profiles p on p.id = f.profile_id
  where f.id = any (p_ids[1:100]) and p.gym_id in (select private.my_gyms());
$$;

-- ---------------------------------------------------------------------------
-- Las listas que enseñan personas dicen también cuál es su foto
-- ---------------------------------------------------------------------------

drop function public.get_attendees(uuid);
create function public.get_attendees(p_session uuid) returns table (name text, is_me boolean, photo uuid)
language sql stable security definer set search_path = '' as $$
  select private.short_name(p.full_name), p.user_id = auth.uid(), p.photo
  from public.bookings b join public.profiles p on p.id = b.profile_id
  where private.has_role(private.gym_of_session(p_session), 'athlete') and b.session_id = p_session
    and b.status in ('booked', 'attended', 'no_show')
  order by b.queued_at;
$$;

drop function public.get_roster(uuid);
create function public.get_roster(p_session uuid) returns table (
  id uuid, status public.booking_status, profile_id uuid, full_name text, photo uuid
)
language sql stable security definer set search_path = '' as $$
  select b.id, b.status, b.profile_id, p.full_name, p.photo
  from public.bookings b join public.profiles p on p.id = b.profile_id
  where b.session_id = p_session and b.status <> 'cancelled'
    and private.has_role(private.gym_of_session(p_session), 'coach')
  order by b.queued_at;
$$;

drop function public.get_ranking(uuid);
create function public.get_ranking(p_wod uuid) returns table (
  "position" int, name text, is_me boolean, score numeric, extra_reps int, rx boolean, photo uuid
)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.rx desc,
      case when w.score_type = 'time' then r.score else -r.score end, -r.extra_reps)::int,
    private.short_name(p.full_name), p.user_id = auth.uid(), r.score, r.extra_reps, r.rx, p.photo
  from public.wod_results r
  join public.wods w on w.id = r.wod_id
  join public.profiles p on p.id = r.profile_id
  where r.wod_id = p_wod and private.has_role(w.gym_id, 'athlete')
    and (w.published or private.has_role(w.gym_id, 'coach'))
  order by 1, 2;
$$;

drop function public.search_members(uuid, text, text, int);
create function public.search_members(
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
    and (strpos(lower(p.full_name), lower(trim(p_search))) > 0
      or (a.admin and strpos(lower(p.email), lower(trim(p_search))) > 0))
  order by lower(p.full_name), p.id
  limit 50 offset greatest(p_offset, 0);
$$;

drop function public.get_absences(uuid);
create function public.get_absences(p_gym uuid) returns table (
  profile_id uuid, full_name text, email text, phone text, kind text, last_visit date, days_away int,
  usual_per_week numeric, recent_per_week numeric, plan_ends_on date, contacted_on date, snoozed_until date, photo uuid
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.has_role(p_gym, 'admin') then
    return query select a.*, (select p.photo from public.profiles p where p.id = a.profile_id) from private.absences(p_gym) a;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

-- Se lee y se escribe solo con las funciones de arriba.
alter table public.profile_photos enable row level security;
revoke all on public.profile_photos from anon, authenticated;
revoke all on function private.is_photo(text) from public;
revoke all on function public.set_photo(uuid, text), public.get_photos(uuid[]), public.get_attendees(uuid), public.get_roster(uuid),
  public.get_ranking(uuid), public.search_members(uuid, text, text, int), public.get_absences(uuid)
  from public, anon, authenticated;
grant execute on function public.set_photo(uuid, text), public.get_photos(uuid[]), public.get_attendees(uuid), public.get_roster(uuid),
  public.get_ranking(uuid), public.search_members(uuid, text, text, int), public.get_absences(uuid)
  to authenticated;
