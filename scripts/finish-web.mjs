// El último paso de `npm run build:web`, sobre `dist/`:
//
//   * Pone la política de seguridad de `public/_headers` también dentro de cada página, porque hay alojamientos
//     (EAS Hosting) que no mandan esas cabeceras. Aquí el servidor va con su dirección exacta. `frame-ancestors`
//     solo funciona como cabecera.
//   * Completa las direcciones de las vistas previas de los enlaces, que tienen que ser absolutas.
//   * Escribe `sitemap.xml`, si se publican las páginas de `landing/`.
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
for (const name of pages) {
  let html = readFileSync(dist(name), 'utf8')
    // Antes que nada que cargue algo: solo cuenta para lo que viene después.
    .replace(/<meta charset="utf-8"[^>]*>/, (charset) => `${charset}\n<meta http-equiv="Content-Security-Policy" content="${policy}">`);
  if (!html.includes(policy)) throw new Error(`${name}: no se ha podido poner la política de seguridad`);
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
