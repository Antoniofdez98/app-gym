-- Avisos al móvil.
--
--   * Lo que pasa en las reservas y en las altas encola avisos con `private.notify`.
--   * Cada minuto, `private.push_tick` prepara los recordatorios y manda la cola al servicio de
--     Expo, que los entrega a Apple y a Google. `pg_net` hace las peticiones al confirmarse la
--     transacción, así que la respuesta se lee en la pasada siguiente.
--   * Los móviles y la cola están en `private`: la app solo llega a ellos por `register_device`.
--   * Un móvil es de la cuenta, no de un gimnasio; las preferencias sí son de cada ficha.

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table private.push_devices (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[^\[\]]{1,200}\]$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- La sesión con la que se registró: al cerrarla, el móvil deja de recibir avisos.
  session_id uuid,
  updated_at timestamptz not null default now()
);
create index on private.push_devices (user_id);

-- Una fila por aviso y móvil. Se borra al entregarse a Expo, y pasa a `push_receipts`.
create table private.push_queue (
  id bigint generated always as identity primary key,
  token text not null references private.push_devices (token) on delete cascade,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  title text not null,
  body text not null,
  url text not null,
  -- Después de esta hora ya no interesa.
  expires_at timestamptz not null,
  request_id bigint,          -- petición de pg_net en curso
  sent_at timestamptz,
  -- Expo rechaza la tanda entera si un móvil es de otro proyecto: se repite de uno en uno para
  -- que un móvil ajeno no deje sin avisos a los demás.
  alone boolean not null default false
);
create index on private.push_queue (token);
create index on private.push_queue (request_id);

-- Expo dice más tarde si Apple o Google lo aceptaron: así se sabe qué móviles ya no existen.
create table private.push_receipts (
  id text primary key,
  token text not null references private.push_devices (token) on delete cascade,
  created_at timestamptz not null default now(),
  request_id bigint
);
create index on private.push_receipts (token);

alter table public.profiles add column notifications_off text[] not null default '{}'
  check (notifications_off <@ array['waitlist', 'class_changes', 'reminder', 'requests']);
grant update (notifications_off) on public.profiles to authenticated;

alter table public.class_sessions add column reminded_at timestamptz;

-- ---------------------------------------------------------------------------
-- Móviles
-- ---------------------------------------------------------------------------

create function public.register_device(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.session_alive() then raise exception 'not_allowed'; end if;
  -- Si en este móvil estaba otra cuenta, lo que tuviera pendiente no es para quien entra ahora.
  delete from private.push_devices where token = p_token and user_id <> auth.uid();
  insert into private.push_devices (token, user_id, session_id)
  values (p_token, auth.uid(), (auth.jwt() ->> 'session_id')::uuid)
  on conflict (token) do update
    set user_id = excluded.user_id, session_id = excluded.session_id, updated_at = now();
  delete from private.push_devices where token in (
    select token from private.push_devices where user_id = auth.uid()
    order by updated_at desc, token offset 10);
end;
$$;

-- ---------------------------------------------------------------------------
-- Encolar
-- ---------------------------------------------------------------------------

-- `p_kind` se calla si está en `notifications_off`; `p_url` es una ruta de la app.
create function private.notify(
  p_profile uuid, p_kind text, p_title text, p_body text, p_url text,
  p_expires timestamptz default now() + interval '1 day'
) returns void
language sql security definer set search_path = '' as $$
  insert into private.push_queue (token, gym_id, title, body, url, expires_at)
  select d.token, p.gym_id, left(p_title, 150), left(p_body, 400), p_url, p_expires
  from public.profiles p
  join public.gyms g on g.id = p.gym_id and g.active
  join private.push_devices d on d.user_id = p.user_id
  where p.id = p_profile and p.status = 'active' and p_kind <> all (p.notifications_off);
$$;

-- «WOD, mañana a las 19:00»
create function private.class_label(p_session uuid) returns text
language sql stable security definer set search_path = '' as $$
  select t.name || ', ' || case l.starts::date - (now() at time zone g.timezone)::date
      when 0 then 'hoy'
      when 1 then 'mañana'
      else 'el ' || (array['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'])
        [extract(isodow from l.starts)::int] || ' ' || extract(day from l.starts)::int
    end || ' a las ' || to_char(l.starts, 'HH24:MI')
  from public.class_sessions s
  join public.gyms g on g.id = s.gym_id
  join public.class_types t on t.id = s.class_type_id
  cross join lateral (select s.starts_at at time zone g.timezone as starts) l
  where s.id = p_session;
$$;

create function private.notify_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_session public.class_sessions;
  v_gym text;
  v_what text := private.class_label(new.session_id);
  v_url text := '/class/' || new.session_id;
begin
  select * into v_session from public.class_sessions where id = new.session_id;
  if v_session.starts_at <= now() then return null; end if;
  select name into v_gym from public.gyms where id = v_session.gym_id;

  if new.status = 'booked' then
    perform private.notify(new.profile_id, 'waitlist', 'Tienes plaza: ' || v_what,
      'Has entrado desde la lista de espera en ' || v_gym || '. Si no puedes ir, cancela y pasará a otra persona.',
      v_url, v_session.starts_at);
  elsif v_session.cancelled_at is not null then
    perform private.notify(new.profile_id, 'class_changes', 'Clase anulada: ' || v_what,
      v_gym || ' ha anulado la clase. No gasta tu tarifa.', v_url, v_session.starts_at);
  elsif not exists (select 1 from public.profiles where id = new.profile_id and user_id = auth.uid()) then
    perform private.notify(new.profile_id, 'class_changes', 'Ya no estás en ' || v_what,
      v_gym || ' te ha quitado de la clase. No gasta tu tarifa.', v_url, v_session.starts_at);
  end if;
  return null;
end;
$$;
-- Entrar desde la lista de espera, o quedarse fuera de una clase.
create trigger bookings_notify after update of status on public.bookings
  for each row when ((old.status = 'waitlisted' and new.status = 'booked')
    or (old.status in ('booked', 'waitlisted') and new.status = 'cancelled'))
  execute function private.notify_booking();

create function private.notify_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_gym text;
begin
  select name into v_gym from public.gyms where id = new.gym_id;
  if new.status = 'pending' then
    perform private.notify(id, 'requests', 'Nueva alta por aceptar',
      new.full_name || ' quiere unirse a ' || v_gym || '.', '/manage/member/' || new.id, now() + interval '3 days')
    from public.profiles where gym_id = new.gym_id and role = 'admin' and status = 'active';
  elsif tg_op = 'UPDATE' then
    perform private.notify(new.id, 'accepted', 'Ya estás dentro de ' || v_gym,
      'Han aceptado tu alta. Ya puedes ver las clases.', '/', now() + interval '3 days');
  end if;
  return null;
end;
$$;
create trigger profiles_notify_request after insert on public.profiles
  for each row when (new.status = 'pending') execute function private.notify_member();
create trigger profiles_notify_accepted after update of status on public.profiles
  for each row when (old.status = 'pending' and new.status = 'active') execute function private.notify_member();

-- Una hora antes de que venza el plazo para cancelar, que es cuando aún se puede hacer algo. Si
-- eso cae antes de las 8:00, a las 20:00 del día anterior.
create function private.reminder_time(p_starts_at timestamptz, p_deadline_minutes int, p_timezone text)
returns timestamptz
language sql immutable set search_path = '' as $$
  select case when at::time < '08:00' then at::date - 1 + time '20:00' else at end at time zone p_timezone
  from (select (p_starts_at at time zone p_timezone) - make_interval(mins => p_deadline_minutes + 60) as at) l;
$$;

create function private.queue_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_session record;
begin
  for v_session in
    update public.class_sessions s set reminded_at = now()
    from (
      select c.id, g.name, g.cancel_deadline_minutes as deadline
      from public.class_sessions c join public.gyms g on g.id = c.gym_id and g.active
      where c.reminded_at is null and c.cancelled_at is null
        -- Lo más pronto que puede tocar: 48 horas de plazo, la hora de margen y la noche anterior.
        and c.starts_at > now() and c.starts_at < now() + interval '4 days'
        and private.reminder_time(c.starts_at, g.cancel_deadline_minutes, g.timezone) <= now()
      -- Si alguien está reservando, se recuerda en la pasada siguiente.
      for update of c skip locked
    ) due
    where s.id = due.id
    returning s.id, s.starts_at, due.name, due.deadline
  loop
    perform private.notify(b.profile_id, 'reminder', private.class_label(v_session.id),
      'Tienes plaza en ' || v_session.name || '. ' || case
        when v_session.starts_at - make_interval(mins => v_session.deadline) <= now()
          then 'Si no puedes ir, cancela y pasará a otra persona.'
        when v_session.deadline = 0 then 'Puedes cancelar hasta que empiece.'
        when v_session.deadline % 60 = 0 then 'Puedes cancelar hasta ' || v_session.deadline / 60 || ' h antes.'
        else 'Puedes cancelar hasta ' || v_session.deadline || ' min antes.' end,
      '/class/' || v_session.id, v_session.starts_at)
    from public.bookings b where b.session_id = v_session.id and b.status = 'booked';
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Enviar
-- ---------------------------------------------------------------------------

-- El token de acceso es opcional: solo hace falta si se activa la seguridad reforzada en Expo.
create function private.expo_post(p_path text, p_body jsonb) returns bigint
language sql volatile security definer set search_path = '' as $$
  select net.http_post(
    url => 'https://exp.host/--/api/v2/push/' || p_path,
    body => p_body,
    headers => jsonb_strip_nulls(jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json',
      'Authorization', (select 'Bearer ' || decrypted_secret from vault.decrypted_secrets
        where name = 'expo_access_token'))),
    timeout_milliseconds => 15000);
$$;

-- Lo que contestó Expo a una petición: los datos, «rejected» si no la admite, o null si aún no hay
-- respuesta o no sirve.
create function private.expo_reply(p_request bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_reply net._http_response;
begin
  select * into v_reply from net._http_response where id = p_request;
  if v_reply.status_code = 200 then return v_reply.content::jsonb -> 'data'; end if;
  if found then
    raise warning 'avisos: Expo ha respondido % %', v_reply.status_code, left(coalesce(v_reply.error_msg, v_reply.content), 300);
    -- Un 4xx se repetiría igual; un corte o el límite de envíos, no.
    if v_reply.status_code between 400 and 499 and v_reply.status_code <> 429 then return '"rejected"'; end if;
  end if;
  return null;
exception when invalid_text_representation then
  return null;
end;
$$;

create function private.read_tickets() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_request bigint;
  v_reply jsonb;
  v_ticket record;
begin
  for v_request in select distinct request_id from private.push_queue where request_id is not null loop
    v_reply := private.expo_reply(v_request);
    if jsonb_typeof(v_reply) = 'array' then
      -- Los resguardos vienen en el mismo orden que los mensajes.
      for v_ticket in
        select q.id, q.token, t.value ->> 'id' as receipt, t.value #>> '{details,error}' as error, t.value ->> 'message' as message
        from (select id, token, row_number() over (order by id) as n from private.push_queue where request_id = v_request) q
        join jsonb_array_elements(v_reply) with ordinality t (value, n) on t.n = q.n
      loop
        if v_ticket.receipt is not null then
          insert into private.push_receipts (id, token)
          select v_ticket.receipt, token from private.push_devices where token = v_ticket.token
          on conflict do nothing;
        elsif v_ticket.error = 'DeviceNotRegistered' then
          delete from private.push_devices where token = v_ticket.token;
        else
          raise warning 'avisos: % %', v_ticket.error, v_ticket.message;
        end if;
        delete from private.push_queue where id = v_ticket.id;
      end loop;
    elsif v_reply = '"rejected"' then
      delete from private.push_queue where request_id = v_request and alone;
      update private.push_queue set request_id = null, alone = true where request_id = v_request;
    end if;
  end loop;
  -- Sin una respuesta válida en dos minutos, se vuelve a intentar hasta que caduque.
  update private.push_queue set request_id = null where sent_at < now() - interval '2 minutes';
end;
$$;

create function private.send_queue() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_batch record;
begin
  delete from private.push_queue where expires_at <= now();
  -- De 100 en 100, que es lo que admite Expo, y como mucho 5000 avisos por minuto.
  for v_batch in
    select array_agg(m.id) as ids, jsonb_agg(jsonb_build_object(
        'to', m.token, 'title', m.title, 'body', m.body, 'data', jsonb_build_object('url', m.url, 'gym', m.gym_id),
        'sound', 'default', 'priority', 'high', 'channelId', 'default',
        'expiration', extract(epoch from m.expires_at)::bigint) order by m.id) as messages
    from (
      select q.*, (row_number() over (partition by q.alone order by q.id) - 1) / case when q.alone then 1 else 100 end as batch
      from private.push_queue q join private.push_devices d on d.token = q.token
      where q.request_id is null
        and (d.session_id is null or exists (select 1 from auth.sessions s where s.id = d.session_id))
      order by q.alone, q.id limit 5000
    ) m
    group by m.alone, m.batch
  loop
    update private.push_queue set sent_at = now(), request_id = r.id
    from (select private.expo_post('send', v_batch.messages) as id) r where push_queue.id = any (v_batch.ids);
  end loop;
end;
$$;

create function private.check_receipts() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_request bigint;
  v_reply jsonb;
  v_error record;
  v_ids text[];
begin
  for v_request in select distinct request_id from private.push_receipts where request_id is not null loop
    v_reply := private.expo_reply(v_request);
    if jsonb_typeof(v_reply) = 'object' then
      for v_error in
        select r.token, e.value #>> '{details,error}' as error, e.value ->> 'message' as message
        from jsonb_each(v_reply) e join private.push_receipts r on r.id = e.key
        where e.value ->> 'status' = 'error'
      loop
        if v_error.error = 'DeviceNotRegistered' then
          delete from private.push_devices where token = v_error.token;
        else
          raise warning 'avisos: % %', v_error.error, v_error.message;
        end if;
      end loop;
      delete from private.push_receipts where request_id = v_request;
    end if;
  end loop;

  -- Expo los guarda un día. Los que se quedaron sin respuesta no se repiten.
  delete from private.push_receipts where created_at < now() - interval '1 day';
  select array_agg(id) into v_ids from (
    select id from private.push_receipts
    where request_id is null and created_at < now() - interval '15 minutes' order by created_at limit 1000) r;
  if v_ids is not null then
    update private.push_receipts set request_id = r.id
    from (select private.expo_post('getReceipts', jsonb_build_object('ids', to_jsonb(v_ids))) as id) r
    where push_receipts.id = any (v_ids);
  end if;
end;
$$;

create function private.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_reminders();
  perform private.read_tickets();
  perform private.check_receipts();
  perform private.send_queue();
end;
$$;

select cron.schedule('push', '* * * * *', 'select private.push_tick()');

-- Los móviles de sesiones cerradas, y el historial de tareas, que ahora crece cada minuto.
select cron.schedule('clean-push', '40 3 * * *', $$
  delete from private.push_devices d where d.session_id is not null
    and not exists (select 1 from auth.sessions s where s.id = d.session_id);
  delete from cron.job_run_details where end_time < now() - interval '7 days';
$$);

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on all functions in schema private from public;
revoke all on function public.register_device(text) from public, anon, authenticated;
grant execute on function public.register_device(text) to authenticated;
