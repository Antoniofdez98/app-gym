// Manda los cambios a las apps ya instaladas, sin pasar por las tiendas:
//
//   npm run app:update -- preview "Qué cambia"      las de prueba
//   npm run app:update -- production "Qué cambia"   las de las tiendas
//
// Solo sirve para pantallas y lógica. Si desde la última versión compilada ha cambiado algo de la parte
// nativa (una dependencia, `app.json`, los iconos), no manda nada: una app antigua podría cerrarse al
// abrirla. Entonces hay que subir `version` en `app.json` y compilar otra. Con `--sin-comprobar` se
// manda igual, para cuando lo que ha cambiado no llega al móvil (por ejemplo, algo de las pruebas).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const NATIVE = ['package-lock.json', 'app.json', 'app.config.js', 'plugins', 'assets/images'];
const args = process.argv.slice(2);
const force = args.includes('--sin-comprobar');
const [channel, message] = args.filter((arg) => arg !== '--sin-comprobar');

const stop = (text) => { console.error(text); process.exit(1); };
const read = (command, params) => execFileSync(command, params, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const eas = ['-y', 'eas-cli@latest'];

if (!['preview', 'production'].includes(channel) || !message) stop('Uso: npm run app:update -- preview|production "Qué cambia"');
if (read('git', ['status', '--porcelain'])) stop('Hay cambios sin guardar en git.');

const { version } = JSON.parse(readFileSync('app.json', 'utf8')).expo;
const platforms = [];
for (const platform of ['android', 'ios']) {
  const [build] = JSON.parse(read('npx', [...eas, 'build:list', '--platform', platform, '--channel', channel,
    '--runtime-version', version, '--status', 'finished', '--limit', '1', '--json', '--non-interactive']));
  if (!build) { console.log(`${platform}: no hay ninguna app ${version} de «${channel}».`); continue; }
  const commit = build.gitCommitHash;
  let changed;
  try {
    changed = read('git', ['diff', '--name-only', commit, 'HEAD', '--', ...NATIVE]);
  } catch {
    stop(`${platform}: falta el commit ${commit}, del que salió la app. Descárgalo con git fetch.`);
  }
  if (changed && !force) stop(`${platform}: desde la app instalada (${commit.slice(0, 7)}) ha cambiado:\n${changed}\nSube la versión en app.json y compila otra.`);
  platforms.push(platform);
}
if (!platforms.length) stop('No hay a quién mandar la actualización.');

execFileSync('npx', [...eas, 'update', '--channel', channel, '--environment', channel, '--message', message,
  '--platform', platforms.length === 2 ? 'all' : platforms[0], '--non-interactive'], { stdio: 'inherit' });
