// Compila la página para boxes: `boxes.html` y `boxes-files/`.
//
//   node landing/build.mjs             en `dist/`, junto a la app. Sin los datos de quien responde no la publica.
//   node landing/build.mjs --preview   en `dist-landing/`, para verla: con datos de ejemplo y sin enviar nada.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import ts from 'typescript';

import { loadEnv } from '../scripts/env.mjs';

const preview = process.argv.includes('--preview');
const root = join(import.meta.dirname, '..');
loadEnv(root);

const names = ['LANDING_OWNER', 'LANDING_EMAIL', 'EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
const missing = names.filter((name) => !process.env[name]?.trim());
if (missing.length && !preview) {
  console.log(`Página para boxes: no se publica. Falta ${missing.join(', ')} (mira .env.example).`);
  process.exit(0);
}

if (!preview && !process.env.LANDING_OWNER_DETAILS?.trim()) {
  console.warn('Página para boxes: el aviso legal sale incompleto. Falta LANDING_OWNER_DETAILS (NIF y dirección), que la ley exige.');
}

const out = join(root, preview ? 'dist-landing' : 'dist');
const files = join(out, 'boxes-files');
rmSync(files, { recursive: true, force: true });
mkdirSync(files, { recursive: true });
for (const name of ['img', 'fonts', 'styles.css', 'share.png']) cpSync(join(root, 'landing', name), join(files, name), { recursive: true });
cpSync(join(root, 'assets/images/icon.png'), join(files, 'icon.png'));

// Los módulos quedan todos en la misma carpeta y se importan como .js.
for (const source of ['landing/main.ts', 'landing/board.ts', 'src/lib/planner/generate.ts', 'src/lib/planner/exercises.ts']) {
  const code = ts.transpileModule(readFileSync(join(root, source), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText;
  writeFileSync(join(files, basename(source, '.ts') + '.js'), code.replace(/from '[^']*?([\w-]+)\.ts'/g, "from './$1.js'"));
}
// Node necesita saber que son módulos.
writeFileSync(join(files, 'package.json'), '{"type":"module"}');
const { boardHtml, centers, focuses } = await import(pathToFileURL(join(files, 'board.js')));
rmSync(join(files, 'package.json'));

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const value = (name, example) => escape(preview ? example : process.env[name]?.trim() || example);
const chips = (name, options, chosen) => options.map(([key, label]) =>
  `<label class="chip"><input type="radio" name="${name}" value="${key}"${key === chosen ? ' checked' : ''}><span>${label}</span></label>`).join('\n        ');
/** El alto de una imagen WebP (formato VP8), para que la página no salte al cargarla. */
const height = (name) => readFileSync(join(root, 'landing/img', `${name}.webp`)).readUInt16LE(28) & 0x3fff;

const email = value('LANDING_EMAIL', 'correo-pendiente@example.com');
const values = {
  robots: preview ? '<meta name="robots" content="noindex">' : '',
  preview: preview ? '<div class="band notice"><p><strong>Vista previa.</strong> El responsable y el correo son de ejemplo, y el formulario no envía nada.</p></div>' : '',
  'form-preview': preview ? ' data-preview' : '',
  url: preview ? '' : value('EXPO_PUBLIC_SUPABASE_URL').replace(/\/+$/, ''),
  key: preview ? '' : value('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
  owner: value('LANDING_OWNER', 'Nombre del responsable (pendiente)'),
  'owner-details': value('LANDING_OWNER_DETAILS', 'NIF y dirección: pendientes de publicar').replace(/\.$/, ''),
  'email-link': `<a href="mailto:${email}">${email}</a>`,
  centers: chips('center', centers.map(({ key, label }) => [key, label]), 'studio'),
  // Solo se ven las del centro elegido.
  modalities: centers.map(({ key, modalities }) => `<div class="group" data-center="${key}"${key === 'studio' ? '' : ' hidden'}>
        ${chips('modality', modalities, key === 'studio' ? 'barre' : '')}
        </div>`).join('\n        '),
  focuses: chips('focus', focuses, 'full'),
  minutes: chips('minutes', ['45', '60', '75'].map((n) => [n, `${n} min`]), '60'),
  board: boardHtml('barre', 'full', 60, 12),
};
const html = readFileSync(join(root, 'landing/index.html'), 'utf8').replace(/\{\{([\w-]+)(?::([\w-]+))?\}\}/g, (all, name, argument) => {
  if (name === 'h') return String(height(argument));
  if (!(name in values)) throw new Error(`Falta ${all}`);
  return values[name];
});
writeFileSync(join(out, 'boxes.html'), html);
console.log(`Página para boxes: ${join(out, 'boxes.html')}`);
