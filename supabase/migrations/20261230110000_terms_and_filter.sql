-- Normas de uso y filtro de palabras. Google exige aceptar unas normas antes de publicar nada que vean otros,
-- y Apple, un filtro para lo ofensivo.

-- ---------------------------------------------------------------------------
-- Normas de uso (landing/pages/normas.html)
-- ---------------------------------------------------------------------------

-- La fecha del texto. Al cambiarla, se vuelve a pedir a todos: solo si cambia algo que les afecte.
create function private.terms_version() returns date
language sql immutable set search_path = '' as $$ select date '2026-12-30' $$;

-- Es de la cuenta, no de cada centro.
create table public.terms_acceptances (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version date not null,
  accepted_at timestamptz not null default now()
);

create function public.terms_accepted() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.terms_acceptances where user_id = auth.uid() and version >= private.terms_version());
$$;

create function public.accept_terms() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.session_alive() then raise exception 'not_allowed'; end if;
  insert into public.terms_acceptances (user_id, version) values (auth.uid(), private.terms_version())
  on conflict (user_id) do update set version = excluded.version, accepted_at = now()
    where terms_acceptances.version < excluded.version;
end;
$$;

-- ---------------------------------------------------------------------------
-- Filtro de palabras
-- ---------------------------------------------------------------------------

-- Palabras enteras, en minúsculas y sin tildes (la ñ se queda: «cono» y «año» son otra cosa). Solo insultos y
-- sexo sin otro significado: nada que sea un apellido, un apodo o algo que se diga en un entrenamiento.
create table private.banned_words (word text primary key check (word = lower(word) and word !~ '[áéíóúü[:space:]]'));
insert into private.banned_words select unnest(array[
  'puta', 'putas', 'puto', 'putos', 'putita', 'putitas', 'puton', 'hijoputa', 'hijodeputa', 'hijaputa', 'gilipollas', 'malparido', 'malparida',
  'subnormal', 'subnormales', 'mongolo', 'mongolos', 'mongolico', 'mongolica',
  'maricon', 'maricones', 'maricona', 'marica', 'maricas', 'bollera', 'bolleras', 'travelo', 'travelos',
  'sudaca', 'sudacas', 'negrata', 'negratas', 'nazi', 'nazis', 'hitler',
  'coño', 'follar', 'follada', 'folladas', 'mamada', 'mamadas', 'porno', 'pornografia',
  'violador', 'violadores', 'pedofilo', 'pedofilos', 'pederasta', 'pederastas',
  'fuck', 'fucking', 'fucker', 'motherfucker', 'bitch', 'bitches', 'asshole', 'cunt', 'cunts', 'whore', 'whores', 'slut', 'sluts',
  'nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'faggots'
]);

create function private.is_offensive(p_text text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.banned_words
    where word = any (regexp_split_to_array(translate(lower(normalize(p_text, NFC)), 'áéíóúü', 'aeiouu'), '[^a-zñ]+'))
  );
$$;

-- Para decirlo antes de crear la cuenta: ahí un error del servidor llega sin explicación.
create function public.is_name_allowed(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.is_offensive(left(p_name, 200));
$$;

-- Con las columnas que hay que mirar. Lo que ya estaba escrito no se toca: solo se mira lo que cambia.
create function private.reject_offensive() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb := case tg_op when 'UPDATE' then to_jsonb(old) else '{}' end;
  v_column text;
begin
  foreach v_column in array tg_argv loop
    if v_new ->> v_column is distinct from v_old ->> v_column and private.is_offensive(v_new ->> v_column) then
      raise exception 'offensive_text';
    end if;
  end loop;
  return new;
end;
$$;

create trigger profiles_offensive before insert or update of full_name on public.profiles
  for each row execute function private.reject_offensive('full_name');
create trigger announcements_offensive before insert on public.announcements
  for each row execute function private.reject_offensive('title', 'body');
create trigger wods_offensive before insert or update of title, description on public.wods
  for each row execute function private.reject_offensive('title', 'description');
create trigger class_types_offensive before insert or update of name on public.class_types
  for each row execute function private.reject_offensive('name');
create trigger gyms_offensive before insert or update of name on public.gyms
  for each row execute function private.reject_offensive('name');

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

alter table public.terms_acceptances enable row level security;
revoke all on public.terms_acceptances from anon, authenticated;
revoke all on private.banned_words from public, anon, authenticated;
revoke all on function private.terms_version(), private.is_offensive(text), private.reject_offensive() from public;
revoke all on function public.terms_accepted(), public.accept_terms(), public.is_name_allowed(text) from public, anon, authenticated;
grant execute on function public.terms_accepted(), public.accept_terms() to authenticated;
grant execute on function public.is_name_allowed(text) to anon, authenticated;
