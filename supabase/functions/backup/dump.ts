/**
 * La copia, por trozos y directa de Postgres: nunca está entera en la memoria del servidor ni en la
 * de esta función, ocupe lo que ocupe.
 */
import postgres from 'postgres';

const text = new TextEncoder();
/** Un trozo de texto como va dentro de una cadena JSON, sin las comillas. */
const inside = (line: string) => text.encode(JSON.stringify(line).slice(1, -1));

/**
 * Un texto en JSON con una línea por fila. Delante de cada tabla va su nombre y, al final, el recuento:
 * si falta, la copia está cortada. Todo sale de una sola transacción, así que las tablas son del mismo instante.
 */
export async function* dump(database: string): AsyncGenerator<Uint8Array> {
  const sql = postgres(database, { max: 1, prepare: false, onnotice: () => {} });
  try {
    const db = await sql.reserve();
    await db`begin isolation level repeatable read read only`;
    // El límite normal es de dos minutos por consulta.
    await db`set local statement_timeout = 0`;
    const tables = await db<{ name: string; columns: string }[]>`
      select t.name::text, string_agg(format('%I', a.attname), ', ' order by a.attnum) as columns
      from private.backup_tables() with ordinality t (name, n)
      join pg_catalog.pg_attribute a on a.attrelid = t.name and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      group by t.name, t.n order by t.n`;
    let total = 0;
    let first = true;
    for (const { name, columns } of tables) {
      // Los nombres salen del catálogo, ya entrecomillados si hace falta.
      const [{ rows }] = await db.unsafe<{ rows: number }[]>(`select count(*)::float8 as rows from ${name}`);
      yield text.encode(first ? '"' : '\\n');
      yield inside(JSON.stringify({ table: name, rows }));
      first = false;
      total += rows;
      if (!rows) continue;
      // Postgres prepara cada fila como va dentro de la cadena, con su salto de línea delante, y las
      // junta en trozos de uno o dos megas, por páginas de la tabla: de una en una, pasarlas gastaría el
      // tiempo de procesador que tiene la función. Las páginas de una tabla con fotos llevan más cada una.
      // Las comillas y el separador de este CSV no aparecen nunca en un JSON, así que sale tal cual.
      const [{ pages, step }] = await db.unsafe<{ pages: number; step: number }[]>(`
        select (main / 8192)::float8 as pages, greatest(1, 128 * main / greatest(pg_table_size('${name}'), 1))::float8 as step
        from pg_relation_size('${name}') main`);
      const copy = await db.unsafe(`copy (
        select part from generate_series(0, ${pages}, ${step}) page cross join lateral (
          select string_agg('\\n' || substr(line, 2, length(line) - 2), '') as part
          from (select to_json(row_to_json(t)::text)::text as line from (
            select ${columns} from ${name}
            where ctid >= format('(%s,0)', page)::tid and ctid < format('(%s,0)', page + ${step})::tid) t) l
        ) p where part is not null
      ) to stdout with (format csv, quote E'\\x01', delimiter E'\\x02')`).readable();
      for await (const chunk of copy) yield withoutBreaks(chunk as Uint8Array);
    }
    const [end] = await db<{ end: string; migration: string }[]>`
      select now()::text as end, (select max(version) from supabase_migrations.schema_migrations) as migration`;
    await db`commit`;
    yield text.encode('\\n');
    yield inside(JSON.stringify({ end: end.end, rows: total, migration: end.migration }));
    yield text.encode('"');
  } finally {
    await sql.end({ timeout: 0 });
  }
}

/** COPY acaba cada trozo con un salto de línea, que no puede ir dentro de una cadena JSON: un espacio sí. */
function withoutBreaks(chunk: Uint8Array) {
  for (let i = chunk.indexOf(10); i >= 0; i = chunk.indexOf(10, i + 1)) chunk[i] = 32;
  return chunk;
}

/** Como el cuerpo de una respuesta. Si algo falla a medias, la descarga se corta con un error. */
export function toStream(parts: AsyncGenerator<Uint8Array>): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await parts.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        console.error(error);
        controller.error(error);
      }
    },
    async cancel() { await parts.return(undefined); },
  });
}
