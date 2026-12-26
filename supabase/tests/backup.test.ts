/**
 * La copia de seguridad de ida y vuelta: se pide como la tarea de GitHub, se vacía la base de datos
 * local, se restaura y tiene que quedar igual. Al acabar, `npx supabase db reset` devuelve los datos
 * de demostración.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';

import { AUDIENCE, handle, type BackupEnv } from '../functions/backup/handler.ts';

const DATABASE = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const run = (command: string, args: string[]) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e9 });
const sql = (query: string) => run('psql', [DATABASE, '-Atqc', query]).trim();
const status = JSON.parse(run('npx', ['supabase', 'status', '-o', 'json'])) as { API_URL: string; SECRET_KEY: string };

const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const claims = {
  iss: 'https://token.actions.githubusercontent.com', aud: AUDIENCE, repository_id: '42', ref: 'refs/heads/main',
  event_name: 'schedule', nbf: Date.now() / 1000 - 10, exp: Date.now() / 1000 + 300,
};
let pair: CryptoKeyPair;
let env: BackupEnv;

async function token(changes: object = {}, key = pair.privateKey, alg = 'RS256') {
  const text = `${encode({ alg, kid: 'k' })}.${encode({ ...claims, ...changes })}`;
  return `${text}.${Buffer.from(await crypto.subtle.sign(RSA.name, key, Buffer.from(text))).toString('base64url')}`;
}
const ask = (bearer: string, body?: string, using = env) =>
  handle(new Request('http://x', { method: 'POST', body, headers: { Authorization: `Bearer ${bearer}` } }), using);
const newPair = () => crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);

before(async () => {
  pair = await newPair();
  const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'k' };
  env = {
    supabaseUrl: status.API_URL, secretKey: status.SECRET_KEY, stripeKey: '', stripeUrl: '', webhookSecret: '', webUrl: '',
    repository: '42', databaseUrl: DATABASE, keys: async () => [jwk],
  };
});

test('solo la pide la tarea de nuestro repositorio', async () => {
  const bad = {
    'otro repositorio': await token({ repository_id: '43' }),
    'otra rama': await token({ ref: 'refs/heads/otra' }),
    'una propuesta de cambios': await token({ event_name: 'pull_request' }),
    'un token para otro servicio': await token({ aud: 'https://github.com/x' }),
    'otro emisor': await token({ iss: 'https://example.com' }),
    'un token caducado': await token({ exp: Date.now() / 1000 - 1 }),
    'otra firma': await token({}, (await newPair()).privateKey),
    'otro algoritmo': await token({}, pair.privateKey, 'none'),
    'sin token': '',
    'la clave secreta': status.SECRET_KEY,
  };
  for (const [name, value] of Object.entries(bad)) assert.equal((await ask(value)).status, 401, name);
  assert.equal((await ask(await token({ repository_id: '' }), undefined, { ...env, repository: '' })).status, 401, 'sin repositorio configurado');
});

test('la copia se restaura entera, y no sobre un proyecto con datos', async () => {
  // Una fila con lo que suele romperse: comillas, barras, saltos de línea y emojis.
  sql(`update public.gyms set name = E'Box "raro" \\\\ \\n 💪' where id = (select id from public.gyms order by id limit 1)`);
  const response = await ask(await token());
  assert.equal(response.status, 200);
  const copy = await response.json() as string;
  assert.match(copy, /raro/);

  const folder = mkdtempSync(join(tmpdir(), 'copia-'));
  const file = join(folder, 'copia.ndjson');
  writeFileSync(file, copy);
  const restore = (path = file) => run('psql', [DATABASE, '-v', `copia=${path}`, '-f', 'scripts/restore.sql']);
  assert.throws(() => restore(), /ya tiene datos/);

  run('npx', ['supabase', 'db', 'reset', '--no-seed']);
  assert.equal(sql('select count(*) from public.gyms'), '0');
  const cut = join(folder, 'cortada.ndjson');
  writeFileSync(cut, copy.trimEnd().split('\n').slice(0, -1).join('\n') + '\n');
  assert.throws(() => restore(cut), /cortada/);

  restore();
  const rows = (text: string) => text.trimEnd().split('\n').slice(0, -1).sort();
  const again = await (await ask(await token())).json() as string;
  assert.deepEqual(rows(again), rows(copy));
});

test('una copia grande sale por trozos', async () => {
  // Unos 100 MB: preparada entera, pasaría de lo que admite el servidor en memoria.
  sql(`create table public.relleno as select n, repeat(md5(n::text), 32) as texto from generate_series(1, 100000) n`);
  try {
    const response = await ask(await token());
    let bytes = 0;
    let biggest = 0;
    let last = '';
    for await (const chunk of response.body!) {
      bytes += chunk.length;
      biggest = Math.max(biggest, chunk.length);
      last = (last + Buffer.from(chunk).toString()).slice(-200);
    }
    assert.ok(bytes > 100_000_000, `${bytes}`);
    assert.ok(biggest < 5_000_000, `${biggest}`);
    assert.match(last, /\\"end\\":.*\\"migration\\":\\"\d+\\"\}"$/);
  } finally {
    sql('drop table public.relleno');
  }
});

test('si no puede leer la base de datos, contesta con un error', async () => {
  const broken = { ...env, databaseUrl: DATABASE.replace('54322', '1') };
  assert.equal((await ask(await token(), undefined, broken)).status, 500);
});

test('apunta cuándo se guardó', async () => {
  assert.equal((await ask(await token(), '{"bytes":1234}')).status, 200);
  assert.equal(sql('select bytes from private.backups order by at desc limit 1'), '1234');
});
