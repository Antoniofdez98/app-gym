// El último paso de `npm run build:web`, sobre `dist/`:
//
//   * Pone la política de seguridad de `public/_headers` también dentro de cada página, porque hay alojamientos
//     (EAS Hosting) que no mandan esas cabeceras. Aquí el servidor va con su dirección exacta. `frame-ancestors`
//     solo funciona como cabecera.
//   * Quita la «@» de los nombres de `assets/` (letras, iconos @2x): Cloudflare los redirige a sí mismos sin fin.
//   * Comprueba que todo lo de `_expo/` y `assets/` lleva la huella de su contenido en el nombre: el navegador lo
//     guarda un año (`public/_headers`), así que con el mismo nombre no puede cambiar nunca.
//   * Declara las letras en la página de la app y las pide a la vez que el código. Si no, la app las pide cuando
//     ya ha arrancado y espera por ellas sin pintar nada.
//   * Completa las direcciones de las vistas previas de los enlaces, que tienen que ser absolutas.
//   * Escribe `sitemap.xml`, si se publican las páginas de `landing/`.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { loadEnv } from './env.mjs';

const root = join(import.meta.dirname, '..');
loadEnv(root);
const web = (process.env.EXPO_PUBLIC_WEB_URL ?? '').trim().replace(/\/+$/, '');
const server = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL).origin;

const policy = readFileSync(join(root, 'public/_headers'), 'utf8').match(/Content-Security-Policy: (.+)/)[1]
  .replace(/; frame-ancestors [^;]+/, '')
  .replace(/connect-src [^;]+/, `connect-src 'self' ${server}`);

const dist = (name) => join(root, 'dist', name);
const pages = readdirSync(dist('')).filter((file) => file.endsWith('.html'));
const files = (folder) => readdirSync(dist(folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(dist('').length).replaceAll('\\', '/'));
const renamed = files('assets').filter((name) => name.includes('@')).map((name) => [name, name.replaceAll('@', '_')]);
for (const [from, to] of renamed) {
  mkdirSync(dirname(dist(to)), { recursive: true });
  renameSync(dist(from), dist(to));
}
for (const name of files('_expo').filter((file) => /\.(js|css)$/.test(file))) {
  const code = readFileSync(dist(name), 'utf8');
  const fixed = renamed.reduce((text, [from, to]) => text.replaceAll(from, to), code);
  if (/\/assets\/[^"'`\s]*@/.test(fixed)) throw new Error(`${name}: queda una dirección de assets/ con «@»`);
  if (fixed === code) continue;
  // El nombre dice qué contiene, por si alguien lo guarda: con otro contenido necesita otro nombre.
  const hash = createHash('sha256').update(fixed).digest('hex').slice(0, 8);
  const to = name.replace(/(\.\w+)$/, `-${hash}$1`);
  renameSync(dist(name), dist(to));
  writeFileSync(dist(to), fixed);
  const users = [...files('_expo'), ...pages].filter((file) => readFileSync(dist(file), 'utf8').includes(name));
  if (users.some((file) => !file.endsWith('.html'))) throw new Error(`${name}: lo carga otro archivo, que también habría que renombrar`);
  for (const file of users) writeFileSync(dist(file), readFileSync(dist(file), 'utf8').replaceAll(name, to));
}

const unhashed = [...files('_expo'), ...files('assets')].filter((name) => !/[.-][0-9a-f]{32}[._-]/.test(name));
if (unhashed.length) throw new Error(`Sin huella en el nombre, y el navegador los guardaría un año: ${unhashed.join(', ')}`);

// Lo mismo que escribe `expo-font` al cargar una letra, con el nombre del archivo como nombre de la familia, que
// es como las registra `useFonts` en `src/app/_layout.tsx`: al encontrarlas declaradas, no espera.
const fonts = files('assets').filter((name) => name.endsWith('.ttf')).sort().map((name) => ({ name, family: name.split('/').pop().split('.')[0] }));
const fontFaces = `<style id="expo-generated-fonts">${fonts.map(({ name, family }) => `@font-face{font-family:"${family}";src:url("${name}");font-display:auto}`).join('')}</style>`;
// Al final de la página y no en la cabecera: ahí Chrome espera por ellas antes de pintar nada, ni el arranque.
const fontLoads = fonts.map(({ name }) => `<link rel="preload" as="font" type="font/ttf" href="${name}" crossorigin />`).join('\n    ');

for (const name of pages) {
  let html = readFileSync(dist(name), 'utf8')
    // Antes que nada que cargue algo: solo cuenta para lo que viene después.
    .replace(/<meta charset="utf-8"[^>]*>/, (charset) => `${charset}\n<meta http-equiv="Content-Security-Policy" content="${policy}">`);
  if (!html.includes(policy)) throw new Error(`${name}: no se ha podido poner la política de seguridad`);
  if (name === 'index.html' && fonts.length) {
    html = html.replace('</head>', `  ${fontFaces}\n  </head>`).replace('</body>', `  ${fontLoads}\n  </body>`);
    if (!html.includes(fontFaces) || !html.includes(fontLoads)) throw new Error('index.html: no se han podido declarar las letras');
  }
  if (web) {
    html = html.replace(/(property="og:(?:image|url)" content="|rel="canonical" href=")\//g, `$1${web}/`);
  }
  writeFileSync(dist(name), html);
}
if (web && existsSync(dist('boxes.html'))) {
  const urls = pages.filter((name) => name !== 'index.html').map((name) => `<url><loc>${web}/${name.replace('.html', '')}</loc></url>`);
  writeFileSync(dist('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>
`);
  appendFileSync(dist('robots.txt'), `\nSitemap: ${web}/sitemap.xml\n`);
}
console.log(`Web terminada${web ? ` para ${web}` : '. Sin EXPO_PUBLIC_WEB_URL, los enlaces compartidos salen sin imagen'}.`);
