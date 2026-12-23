// Sube la documentación y el roadmap al panel de la plataforma: `npm run docs:publish -- <carpeta>/panel.json`.
//
// `panel.json` tiene `docs`, los documentos en orden ({ slug, section, title, description, file }), y
// `roadmap`, un .md con un apartado por fase y una tabla «Qué | Estado | Detalle» en cada uno. Los
// archivos (.md o .html) se buscan desde su carpeta. Solo se sube lo que ha cambiado, y se quita del
// panel lo que ya no está. Los documentos no van en el repositorio, que es público.
//
// Con SUPABASE_PROJECT_REF y SUPABASE_ACCESS_TOKEN se sube a ese proyecto; con `--sql archivo.sql`
// se escribe el SQL, para el servidor local.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { Marked } from 'marked';
import sharp from 'sharp';

const args = process.argv.slice(2);
const sqlFile = args.includes('--sql') ? args[args.indexOf('--sql') + 1] : null;
const list = args.find((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--sql');
const { SUPABASE_PROJECT_REF: ref, SUPABASE_ACCESS_TOKEN: token } = process.env;
if (!list || (!sqlFile && !(ref && token))) {
  console.error('Uso: npm run docs:publish -- <carpeta>/panel.json [--sql archivo.sql]\nSin --sql hacen falta SUPABASE_PROJECT_REF y SUPABASE_ACCESS_TOKEN.');
  process.exit(1);
}

const folder = dirname(resolve(list));
const panel = JSON.parse(readFileSync(list, 'utf8'));
const docs = panel.docs.map((doc) => ({ ...doc, path: resolve(folder, doc.file) }));

const STYLE = `
:root{color-scheme:light;--bg:#fff;--soft:#F3F5F9;--line:#D5DBE7;--ink:#16233F;--muted:#56617A}
[data-theme=dark]{color-scheme:dark;--bg:#0B1222;--soft:#151F37;--line:#2C3A5A;--ink:#F3F5FA;--muted:#A6B1C8}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Figtree_400Regular,system-ui,sans-serif}
main{max-width:800px;margin:0 auto;padding:28px 20px 72px;overflow-wrap:break-word}
h1,h2,h3{font-family:Figtree_800ExtraBold,system-ui,sans-serif;font-weight:400;line-height:1.2;letter-spacing:-.02em;text-wrap:balance}
h1{font-size:34px;margin:0 0 16px}h2{font-size:24px;margin:44px 0 10px}h3{font-size:19px;margin:28px 0 8px}
strong,th{font-family:Figtree_700Bold,system-ui,sans-serif;font-weight:400}
p,ul,ol,blockquote,pre{margin:0 0 14px}p,li{max-width:68ch}li{margin-bottom:6px}ul,ol{padding-left:24px}
a{color:inherit;text-underline-offset:3px}
img{display:block;max-width:100%;height:auto;border:1px solid var(--line);border-radius:12px;margin:14px 0}
blockquote{margin-left:0;padding:12px 16px;background:var(--soft);border-radius:12px}blockquote>:last-child{margin:0}
code{background:var(--soft);border-radius:4px;padding:1px 5px;font-size:.9em}
pre{background:var(--soft);border-radius:12px;padding:14px;overflow-x:auto}pre code{padding:0;background:none}
.table{overflow-x:auto;margin:0 0 18px}table{border-collapse:collapse;width:100%;font-size:15px}
th,td{text-align:left;vertical-align:top;padding:9px 14px 9px 0;border-bottom:1px solid var(--line)}
@media(max-width:620px){td,th{min-width:120px}}`;

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Los apartados se enlazan con los mismos nombres que en GitHub.
const anchor = (text) => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}_\- ]/gu, '').replaceAll(' ', '-');

/** Al doble del ancho al que se va a ver. */
async function image(path, width = 700) {
  const data = await sharp(path).resize({ width: width * 2, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  return `data:image/webp;base64,${data.toString('base64')}`;
}

/** A dónde lleva un enlace dentro del panel. Uno a un archivo que no está en la lista se queda en texto. */
function target(href, from) {
  if (/^(https?|mailto):/.test(href)) return { href, blank: true };
  if (href.startsWith('#')) return { href: `about:srcdoc${href}` };
  const [file, hash] = href.split('#');
  const doc = docs.find((d) => d.path === resolve(dirname(from), decodeURI(file)));
  if (!doc) console.warn(`  Aviso: ${href} no está en el panel; el enlace se queda en texto.`);
  return doc && { href: `/panel/docs/${doc.slug}${hash ? `#${hash}` : ''}`, top: true };
}

async function fromMarkdown(doc) {
  const text = readFileSync(doc.path, 'utf8');
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        return `<h${depth} id="${escape(anchor(html))}">${html}</h${depth}>\n`;
      },
      link({ href, tokens }) {
        const html = this.parser.parseInline(tokens);
        const to = target(href, doc.path);
        if (!to) return html;
        return `<a href="${escape(to.href)}"${to.blank ? ' target="_blank" rel="noreferrer"' : to.top ? ' target="_top"' : ''}>${html}</a>`;
      },
    },
  });
  let html = marked.parse(text).replaceAll('<table>', '<div class="table"><table>').replaceAll('</table>', '</table></div>');
  const tags = [...new Set(html.match(/<img [^>]+>/g))];
  const embedded = await Promise.all(tags.map(async (tag) => {
    const src = tag.match(/ src="([^"]+)"/)[1];
    if (/^(https?|data):/.test(src)) return tag;
    const width = Number(tag.match(/ width="(\d+)"/)?.[1]) || undefined;
    return tag.replace(src, await image(resolve(dirname(doc.path), decodeURI(src)), width));
  }));
  tags.forEach((tag, i) => { html = html.replaceAll(tag, () => embedded[i]); });
  return `<!DOCTYPE html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(doc.title)}</title><style>${STYLE}</style></head><body><main>${html}</main></body></html>`;
}

const literal = (value) => {
  const text = String(value);
  let tag = '$d$';
  for (let i = 0; text.includes(tag); i++) tag = `$d${i}$`;
  return `${tag}${text}${tag}`;
};

async function query(sql) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: sql }),
  });
  if (!response.ok) throw new Error(`Supabase ha respondido ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return response.json();
}

const STATUS = {
  'En curso': 'doing', 'Depende de ti': 'waiting', Pendiente: 'todo', Propuesta: 'idea', Hecho: 'done', Descartado: 'discarded',
};

/** Las filas del roadmap, en el orden del documento. */
function readRoadmap(path) {
  // En el panel se enseñan como texto, sin formato.
  const plain = (cell) => cell.text.replace(/[*`]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
  let phase = '';
  return new Marked().lexer(readFileSync(path, 'utf8')).flatMap((token) => {
    if (token.type === 'heading' && token.depth === 2) phase = token.text;
    if (token.type !== 'table') return [];
    return token.rows.map(([title, status, detail]) => {
      if (!STATUS[plain(status)]) throw new Error(`Roadmap: «${plain(status)}» no es un estado (${plain(title)}). Valen: ${Object.keys(STATUS).join(', ')}.`);
      return { phase, title: plain(title), status: STATUS[plain(status)], detail: detail ? plain(detail) : '' };
    });
  });
}

const current = sqlFile ? [] : await query('select slug, hash from public.platform_docs');
const statements = [];
for (const [position, doc] of docs.entries()) {
  const html = doc.path.endsWith('.md') ? await fromMarkdown(doc) : readFileSync(doc.path, 'utf8');
  const hash = createHash('sha256').update(html).digest('hex');
  const about = { section: doc.section, title: doc.title, description: doc.description ?? '' };
  const same = current.find((d) => d.slug === doc.slug)?.hash === hash;
  if (!same) {
    // La API rechaza las peticiones de unos pocos megas.
    const slug = literal(doc.slug);
    statements.push(`delete from private.platform_doc_parts where slug = ${slug};`);
    html.match(/[^]{1,400000}/gu).forEach((part, n) => {
      statements.push(`insert into private.platform_doc_parts values (${slug}, ${n}, ${literal(part)});`);
    });
  }
  statements.push(same
    ? `update public.platform_docs set section = ${literal(about.section)}, title = ${literal(about.title)}, description = ${literal(about.description)}, position = ${position} where slug = ${literal(doc.slug)};`
    : `insert into public.platform_docs (slug, section, title, description, position, html, hash)
select ${[doc.slug, about.section, about.title, about.description].map(literal).join(', ')}, ${position}, string_agg(part, '' order by n), ${literal(hash)}
from private.platform_doc_parts where slug = ${literal(doc.slug)}
on conflict (slug) do update set section = excluded.section, title = excluded.title, description = excluded.description, position = excluded.position,
  updated_at = case when platform_docs.hash = excluded.hash then platform_docs.updated_at else now() end, html = excluded.html, hash = excluded.hash;`);
  console.log(`${same ? 'Igual  ' : 'Sube   '} ${doc.slug} (${Math.round(html.length / 1024)} KB)`);
}
statements.push('delete from private.platform_doc_parts;');
statements.push(`delete from public.platform_docs where slug not in (${docs.map((d) => literal(d.slug)).join(', ')});`);


if (panel.roadmap) {
  const items = readRoadmap(resolve(folder, panel.roadmap)).map((item, position) => ({ position, ...item }));
  // Lo que cambia de estado o de texto lleva la fecha de hoy; lo demás conserva la suya.
  statements.push(`with next as (select * from jsonb_to_recordset(${literal(JSON.stringify(items))}::jsonb) as r (position int, phase text, title text, status text, detail text)),
gone as (delete from public.platform_roadmap where title not in (select title from next))
insert into public.platform_roadmap as r (position, phase, title, status, detail) select * from next
on conflict (title) do update set position = excluded.position, phase = excluded.phase, status = excluded.status, detail = excluded.detail,
  updated_at = case when (r.status, r.detail) = (excluded.status, excluded.detail) then r.updated_at else now() end;`);
  console.log(`Roadmap  ${items.length} puntos`);
}

if (sqlFile) writeFileSync(sqlFile, statements.join('\n'));
else for (const statement of statements) await query(statement);
console.log(sqlFile ? `Escrito en ${sqlFile}` : 'Documentación publicada.');
