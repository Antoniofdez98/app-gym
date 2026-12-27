// Sirve `dist/` como en producción: con las cabeceras de `public/_headers` y `index.html` en las
// rutas que no son un archivo (`/boxes` sí lo es: `boxes.html`). Solo para las pruebas.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const root = resolve('dist');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.wav': 'audio/wav', '.wasm': 'application/wasm',
};
const headers = readFileSync('public/_headers', 'utf8').split('/_expo/static/')[0].split('\n')
  .map((line) => line.match(/^ {2}([\w-]+): (.+)$/)).filter(Boolean)
  // En local, Supabase no está en su dominio.
  .map(([, name, value]) => [name, value.replace('https://*.supabase.co', 'http://127.0.0.1:54321')]);

createServer((request, response) => {
  const path = join(root, decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  const isFile = (name) => name.startsWith(root) && existsSync(name) && statSync(name).isFile();
  const file = [path, `${path}.html`].find(isFile) ?? join(root, 'index.html');
  for (const [name, value] of headers) response.setHeader(name, value);
  response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
  response.end(readFileSync(file));
}).listen(8081);
