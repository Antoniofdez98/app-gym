-- Una foto por persona, la misma en todos sus centros. Hasta ahora era una por ficha: quien estaba en dos
-- centros tenía que ponerla dos veces, y se guardaba dos veces.
--
-- `profiles.photo` sigue en cada ficha, ahora con el mismo valor en todas las de la persona. Así las
-- listas y las apps ya instaladas funcionan igual que antes.

alter table public.profile_photos
  add column user_id uuid references auth.users (id) on delete cascade;
update public.profile_photos f set user_id = p.user_id from public.profiles p where p.id = f.profile_id;

-- Quien tenía varias se queda con la última que puso. No se guardaba cuándo: lo dice la transacción que
-- creó cada fila, que nunca se modifica.
delete from public.profile_photos where id not in (
  select distinct on (user_id) id from public.profile_photos order by user_id, age(xmin), id);

-- Borra también la restricción única y la clave ajena de `profile_id`.
alter table public.profile_photos drop column profile_id;
alter table public.profile_photos alter column user_id set not null, add unique (user_id);

update public.profiles p set photo = f.id
from public.profile_photos f where f.user_id = p.user_id and p.photo is distinct from f.id;

comment on column public.profiles.photo is
  'La foto de la persona, repetida en todas sus fichas. Null: sin foto. Se pone con `set_photo`.';

-- La ficha en un centro nuevo nace con la foto que ya tenía.
create function private.use_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- `for share`: si la está cambiando a la vez, una espera a la otra.
  select f.id into new.photo from public.profile_photos f where f.user_id = new.user_id for share;
  return new;
end;
$$;
create trigger profiles_use_photo before insert on public.profiles
  for each row execute function private.use_photo();
revoke all on function private.use_photo() from public;

-- Cada persona pone la suya, desde cualquiera de sus fichas. Con `p_image` null se quita, y eso también puede
-- hacerlo la administración de un centro donde esté. Las dos cosas valen para todos sus centros.
create or replace function public.set_photo(p_profile uuid, p_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_id uuid;
begin
  if not (p_profile in (select private.my_profiles())
    or p_image is null and private.has_role(private.gym_of_profile(p_profile), 'admin')) then
    raise exception 'not_allowed';
  end if;
  if p_image is not null and private.is_photo(p_image) is not true then raise exception 'invalid_photo'; end if;
  select user_id into v_user from public.profiles where id = p_profile;
  if p_image is null then
    delete from public.profile_photos where user_id = v_user;
  else
    -- Con otro identificador, para que la app la vuelva a descargar.
    insert into public.profile_photos (user_id, image) values (v_user, p_image)
    on conflict (user_id) do update set id = gen_random_uuid(), image = excluded.image
    returning id into v_id;
  end if;
  update public.profiles set photo = v_id where user_id = v_user;
end;
$$;

-- La ve quien comparte algún centro con esa persona.
create or replace function public.get_photos(p_ids uuid[]) returns table (id uuid, image text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.image from public.profile_photos f
  where f.id = any (p_ids[1:100]) and exists (select 1 from public.profiles p
    where p.user_id = f.user_id and p.gym_id in (select private.my_gyms()));
$$;
