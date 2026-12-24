-- Devuelve una copia de seguridad a un proyecto de Supabase recién creado y con las migraciones puestas.
--
--   age -d -i clave.txt copia.ndjson.gz.age | gunzip > copia.ndjson
--   psql "<conexión directa del proyecto nuevo>" -v copia=copia.ndjson -f scripts/restore.sql
--
-- O entra todo o no entra nada. Si el proyecto ya tiene centros, no hace nada.
\set ON_ERROR_STOP on
begin;
create temp table copia (n bigint generated always as identity, linea json);
-- psql no cambia las variables dentro de \copy.
\set orden '\\copy copia (linea) from ' :'copia' ' with (format csv, quote E''\\x01'', delimiter E''\\x02'')'
:orden
-- Sin disparadores ni claves ajenas: los datos ya eran coherentes.
set local session_replication_role = replica;
do $$
declare
  t record;
  v_columns text;
  v_count bigint;
  v_end json := (select linea from copia order by n desc limit 1);
  v_migration text := (select max(version) from supabase_migrations.schema_migrations);
begin
  if v_end ->> 'end' is null then raise exception 'La copia está cortada'; end if;
  if v_end ->> 'migration' <> v_migration then
    raise exception 'La copia es de la migración % y el proyecto está en la %', v_end ->> 'migration', v_migration;
  end if;
  if exists (select 1 from public.gyms) then raise exception 'Este proyecto ya tiene datos'; end if;
  -- Primero se vacía todo, por si las migraciones han dejado alguna fila.
  for t in select * from (
    select n, linea ->> 'table' as name, (linea ->> 'rows')::bigint as rows,
      row_number() over (order by n) as position
    from copia where linea ->> 'table' is not null and linea ->> 'rows' is not null and json_typeof(linea -> 'rows') = 'number'
      and (select count(*) from json_object_keys(linea)) = 2
  ) x order by n loop
    execute format('delete from %s', t.name::regclass);
    select string_agg(format('%I', attname), ', ' order by attnum) into v_columns from pg_attribute
    where attrelid = t.name::regclass and attnum > 0 and not attisdropped and attgenerated = '';
    execute format('insert into %1$s (%2$s) overriding system value
      select %2$s from copia c, json_populate_record(null::%1$s, c.linea) where c.n > $1 and c.n <= $1 + $2', t.name::regclass, v_columns)
      using t.n, t.rows;
    get diagnostics v_count = row_count;
    if v_count <> t.rows then raise exception '%: % filas de %', t.name, v_count, t.rows; end if;
  end loop;
  -- Los contadores siguen donde iban.
  for t in select a.attrelid::regclass as name, a.attname from pg_attribute a join pg_class c on c.oid = a.attrelid
    where a.attidentity <> '' and c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) loop
    execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce(max(%I), 0) + 1, false) from %s', t.name, t.attname, t.attname, t.name);
  end loop;
  raise notice 'Restauradas % filas del %', v_end ->> 'rows', v_end ->> 'end';
end;
$$;
commit;
