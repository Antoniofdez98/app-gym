-- Avisos del gimnasio a todos sus socios: «mañana cerramos».
--
--   * Los publica la administración. Se ven en «Clases» hasta el día elegido y llegan al móvil.
--   * No se editan: el aviso del móvil ya ha salido. Se borran y se publica otro.

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 1000),
  -- El último día que se ve.
  visible_until date not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index on public.announcements (gym_id, created_at desc);

alter table public.profiles drop constraint profiles_notifications_off_check,
  add constraint profiles_notifications_off_check
    check (notifications_off <@ array['waitlist', 'class_changes', 'reminder', 'requests', 'absences', 'news']);

create function public.post_announcement(p_gym uuid, p_title text, p_body text, p_until date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := private.tz(p_gym);
  v_today date;
  v_title text := trim(p_title);
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
begin
  if not private.has_role(p_gym, 'admin') then raise exception 'not_allowed'; end if;
  v_today := (now() at time zone v_tz)::date;
  if p_until is null or p_until not between v_today and v_today + 60 then raise exception 'invalid_until'; end if;
  -- Un descuido o una cuenta robada no llenan de avisos los móviles de todos.
  perform 1 from public.gyms where id = p_gym for no key update;
  if (select count(*) from public.announcements where gym_id = p_gym and created_at > now() - interval '1 day') >= 5 then
    raise exception 'too_many_announcements';
  end if;
  insert into public.announcements (gym_id, title, body, visible_until)
  values (p_gym, v_title, v_body, p_until) returning id into v_id;
  -- El móvil solo lo enseña mientras sirva: hasta que acabe ese día y, como mucho, dos días.
  perform private.notify(p.id, 'news', v_title, case v_body when '' then g.name else v_body end, '/',
    least((p_until + 1)::timestamp at time zone v_tz, now() + interval '2 days'))
  from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.gym_id = p_gym and p.status = 'active' and p.user_id <> auth.uid();
  return v_id;
end;
$$;

-- Borrar uno no puede servir para saltarse el límite del día: se esconde, y se borra de verdad después.
create function public.remove_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.announcements a set removed_at = now()
  where a.id = p_id and private.has_role(a.gym_id, 'admin');
  if not found then raise exception 'not_allowed'; end if;
end;
$$;

select cron.schedule('clean-announcements', '50 3 * * *', $$
  delete from public.announcements
  where removed_at < now() - interval '1 day' or visible_until < now() - interval '1 year';
$$);

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to authenticated;
create policy "leer" on public.announcements for select to authenticated
  using (removed_at is null and gym_id in (select private.my_gyms()));

revoke all on function public.post_announcement(uuid, text, text, date), public.remove_announcement(uuid)
  from public, anon, authenticated;
grant execute on function public.post_announcement(uuid, text, text, date), public.remove_announcement(uuid) to authenticated;
