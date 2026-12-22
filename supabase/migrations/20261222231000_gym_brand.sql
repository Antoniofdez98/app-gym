-- El logo y el color de cada gimnasio dentro de la app.

-- El color viaja con el gimnasio, para pintar bien desde el principio. El logo pesa más: va aparte
-- y `logo_at` dice si ha cambiado, para que la app lo descargue una sola vez.
alter table public.gyms
  add column brand_color text check (brand_color ~ '^#[0-9A-F]{6}$'),
  add column logo_dark boolean not null default false,
  add column logo_at timestamptz;
comment on column public.gyms.brand_color is 'Null: los colores de la app.';
comment on column public.gyms.logo_dark is 'El logo necesita un fondo oscuro para verse.';

-- Solo PNG, que no puede llevar código, y de 512 píxeles de lado como mucho: lo dice su cabecera.
create function private.is_logo(p_image text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  v_head bytea;
begin
  if char_length(p_image) > 300000
    or p_image !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]{40,}={0,2}$' then
    return false;
  end if;
  v_head := decode(substr(p_image, 23, 32), 'base64');
  return (get_byte(v_head, 16) << 24) + (get_byte(v_head, 17) << 16)
      + (get_byte(v_head, 18) << 8) + get_byte(v_head, 19) between 1 and 512
    and (get_byte(v_head, 20) << 24) + (get_byte(v_head, 21) << 16)
      + (get_byte(v_head, 22) << 8) + get_byte(v_head, 23) between 1 and 512;
end;
$$;

create table public.gym_logos (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  image text not null check (private.is_logo(image))
);

-- Todo a la vez, para que nadie vea el logo nuevo con el color antiguo. Con `p_logo` null, se quita.
create function public.set_gym_brand(p_gym uuid, p_color text, p_logo text, p_logo_dark boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_changed boolean;
begin
  if not private.has_role(p_gym, 'admin') then raise exception 'not_allowed'; end if;
  if p_logo is not null and private.is_logo(p_logo) is not true then raise exception 'invalid_logo'; end if;
  perform 1 from public.gyms where id = p_gym for update;
  v_changed := p_logo is distinct from (select image from public.gym_logos where gym_id = p_gym);
  if p_logo is null then
    delete from public.gym_logos where gym_id = p_gym;
  elsif v_changed then
    insert into public.gym_logos values (p_gym, p_logo)
    on conflict (gym_id) do update set image = excluded.image;
  end if;
  update public.gyms set
    brand_color = upper(p_color),
    logo_dark = p_logo is not null and p_logo_dark,
    logo_at = case when p_logo is null then null when v_changed then clock_timestamp() else logo_at end
  where id = p_gym;
end;
$$;

-- Lo que ve quien abre el enlace para unirse, antes de tener cuenta. Hay que saber el código.
create function public.gym_brand(p_code text)
returns table (name text, brand_color text, logo text, logo_dark boolean)
language sql volatile security definer set search_path = '' as $$
  select g.name, g.brand_color, l.image, g.logo_dark
  from private.find_gym(p_code) g left join public.gym_logos l on l.gym_id = g.id
  where g.id is not null;
$$;

revoke all on public.gym_logos from anon, authenticated;
alter table public.gym_logos enable row level security;
grant select on public.gym_logos to authenticated;
-- Igual que `gyms`: también quien espera a que le acepten.
create policy "leer" on public.gym_logos for select to authenticated
  using (gym_id in (select gym_id from public.profiles where user_id = (select auth.uid())));

revoke all on function private.is_logo(text) from public;
revoke all on function public.set_gym_brand(uuid, text, text, boolean), public.gym_brand(text)
  from public, anon, authenticated;
grant execute on function public.set_gym_brand(uuid, text, text, boolean) to authenticated;
grant execute on function public.gym_brand(text) to anon, authenticated;
