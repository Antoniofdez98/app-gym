/**
 * Los correos de aviso: la Edge Function contra la base de datos local y un Resend de mentira. La última
 * prueba hace el camino entero: el botón del panel, la petición que sale de la base de datos y el correo.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { compose, handle, type Alert, type AlertEnv } from '../functions/health-alert/handler.ts';

const DATABASE = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const run = (command: string, args: string[]) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sql = (query: string) => run('psql', [DATABASE, '-Atqc', query]).trim();
const status = JSON.parse(run('npx', ['supabase', 'status', '-o', 'json'])) as { API_URL: string; SECRET_KEY: string };
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

type Mail = { to: string[]; subject: string; html: string; text: string; key: string };
let mails: Mail[] = [];
let answer = { status: 200, body: {} as object };
const resend = createServer((request, response) => {
  let body = '';
  request.on('data', (part) => { body += part; });
  request.on('end', () => {
    assert.equal(request.headers.authorization, 'Bearer re_x');
    mails.push({ ...JSON.parse(body), key: request.headers['idempotency-key'] });
    response.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.body));
  });
});
const env: AlertEnv = {
  supabaseUrl: status.API_URL, secretKey: status.SECRET_KEY, stripeKey: '', stripeUrl: '', webhookSecret: '',
  webUrl: 'https://web.test', resendKey: 're_x', resendUrl: '',
};
const call = async (using = env, method = 'POST') => (await handle(new Request('http://x', { method }), using)).status;
/** Deja un aviso pendiente, como haría `private.watch_health`. */
const queue = (kind: string, problems = '{}', still = '{}') =>
  Number(sql(`insert into private.alerts (kind, problems, still) values ('${kind}', '${problems}', '${still}') returning id`));
const row = (id: number) => sql(`select tries, taken_at is not null, sent_at is not null from private.alerts where id = ${id}`);
const alert = (changes: Partial<Alert>): Alert =>
  ({ id: 1, kind: 'down', problems: [], still: [], last: false, tries: 0, created_at: '2027-01-01T10:00:00+00:00', ...changes });

before(async () => {
  await new Promise<void>((done) => resend.listen(0, '127.0.0.1', done));
  env.resendUrl = `http://127.0.0.1:${(resend.address() as AddressInfo).port}`;
});
after(() => {
  resend.close();
  sql('delete from private.alerts; delete from private.alert_state');
});
beforeEach(() => {
  mails = [];
  answer = { status: 200, body: {} };
  sql('delete from private.alerts');
});

test('manda lo pendiente a quien lleva la plataforma y lo apunta', async () => {
  const id = queue('down', '{web}', '{backup}');
  assert.equal(await call(), 204);
  assert.deepEqual(mails.map((m) => [m.to, m.subject]), [[['plataforma@demo.test'], 'Barzen: la web no responde']]);
  assert.ok(mails[0].html.includes('href="https://web.test/panel"') && mails[0].text.includes('Abrir el panel: https://web.test/panel'));
  assert.ok(mails[0].text.includes('Sigue sin arreglarse: la copia de seguridad no se hace.'));
  assert.equal(row(id), '0|t|t');
  assert.equal(await call(), 204);
  assert.equal(mails.length, 1, 'una sola vez');
});

test('si Resend lo rechaza, se vuelve a intentar con otra clave', async () => {
  const id = queue('up', '{web}');
  answer = { status: 429, body: { name: 'daily_quota_exceeded' } };
  await call();
  assert.equal(row(id), '1|f|f');
  answer = { status: 200, body: {} };
  await call();
  assert.equal(row(id), '1|t|t');
  assert.equal(mails.length, 2);
  assert.ok(mails[0].key.endsWith('/0') && mails[1].key.endsWith('/1') && mails[0].key.startsWith('barzen-alert/127.0.0.1:54321/'));
});

test('si no se sabe si salió, se repite igual y Resend no lo manda dos veces', async () => {
  const id = queue('test');
  await call({ ...env, resendUrl: 'http://127.0.0.1:1' });
  assert.equal(row(id), '0|t|f');
  await call();
  assert.equal(mails.length, 0, 'mientras alguien lo tiene, nadie más lo coge');
  // Otra petición con esa clave sigue en curso: se deja para la siguiente vuelta.
  sql(`update private.alerts set taken_at = now() - interval '6 minutes'`);
  answer = { status: 409, body: { name: 'concurrent_idempotent_requests' } };
  await call();
  assert.equal(row(id), '0|t|f');
  // Ya salió con esa clave, aunque a otras direcciones.
  sql(`update private.alerts set taken_at = now() - interval '6 minutes'`);
  answer = { status: 409, body: { name: 'invalid_idempotent_request' } };
  await call();
  assert.equal(row(id), '0|t|t');
  assert.equal(new Set(mails.map((m) => m.key)).size, 1, 'siempre con la misma clave');
});

test('quien la llama desde fuera no consigue nada', async () => {
  assert.equal(await call(env, 'GET'), 405);
  assert.equal(await call(), 204);
  const id = queue('down', '{jobs}');
  assert.equal(await call({ ...env, resendKey: '' }), 204);
  assert.equal(await call({ ...env, webUrl: '' }), 204);
  assert.equal(await call({ ...env, secretKey: key }), 204, 'con la clave pública no se leen los avisos');
  assert.equal(row(id), '0|f|f');
  assert.equal(mails.length, 0);
  // Un aviso de hace más de un día ya no se manda.
  sql(`update private.alerts set created_at = now() - interval '25 hours'`);
  await call();
  assert.equal(mails.length, 0);
});

test('varios avisos salen en orden, cada uno con su clave', async () => {
  queue('down', '{backup,web}');
  queue('up', '{backup}', '{web}');
  await call();
  assert.deepEqual(mails.map((m) => m.subject), ['Barzen: fallan varias cosas', 'Barzen: la copia de seguridad vuelve a hacerse']);
  assert.notEqual(mails[0].key, mails[1].key);
  assert.equal(sql('select count(*) from private.alerts where sent_at is null'), '0');
});

test('los textos', () => {
  const text = (changes: Partial<Alert>) => { const { subject, text } = compose(alert(changes), 'https://web.test/panel'); return `${subject}\n${text}`; };
  assert.match(text({ problems: ['web'] }), /^Barzen: la web no responde\nLa web no responde\n\nEl servidor la ha pedido dos veces seguidas/);
  assert.match(text({ problems: ['payments'] }), /Stripe/);
  assert.match(text({ problems: ['backup', 'jobs'] }), /^Barzen: fallan varias cosas\n[^]*La copia de seguridad no se hace\. [^]*Falla una tarea del servidor\. /);
  assert.match(text({ problems: ['web'] }), /Llegará otro correo cuando se arregle\.$/);
  assert.match(text({ problems: ['web'], last: true }), /octavo aviso en 24 horas/);
  assert.match(text({ kind: 'up', problems: ['web'] }), /^Barzen: ya funciona todo\nYa funciona todo\n\nLa web vuelve a responder\.\n/);
  assert.match(text({ kind: 'up', problems: ['web', 'checks'] }), /^Barzen: ya funciona todo\n[^]*La web vuelve a responder\.\n\nEl servidor vuelve a comprobar la web\./);
  assert.match(text({ kind: 'up', problems: ['jobs'], still: ['web', 'backup'] }),
    /^Barzen: las tareas del servidor vuelven a funcionar\n[^]*Sigue sin arreglarse: la web no responde, la copia de seguridad no se hace\./);
  assert.match(text({ kind: 'up', problems: ['jobs', 'web'], still: ['backup'] }), /^Barzen: se han arreglado varias cosas\n/);
  assert.match(text({ kind: 'test' }), /^Barzen: los avisos por correo funcionan\n/);
  assert.match(text({ problems: ['algo-nuevo'] }), /^Barzen: algo falla en el servidor\n/);
  const { html } = compose(alert({ problems: ['web'], still: ['jobs'] }), 'https://web.test/panel?a=1&b=2');
  assert.ok(html.includes('<h2>La web no responde</h2>') && html.includes('href="https://web.test/panel?a=1&#38;b=2"'));
});

test('el botón del panel manda un correo de prueba por el mismo camino que los avisos', async () => {
  // La función, donde la base de datos pueda llamarla: desde su contenedor, esta máquina es `host.docker.internal`.
  const edge = createServer((request, response) => {
    request.resume().on('end', async () => {
      const answered = await handle(new Request('http://x', { method: request.method }), env);
      response.writeHead(answered.status).end();
    });
  });
  await new Promise<void>((done) => edge.listen(0, '0.0.0.0', done));
  const address = `http://host.docker.internal:${(edge.address() as AddressInfo).port}`;
  const platform = createClient(status.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(status.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    assert.equal((await platform.auth.signInWithPassword({ email: 'plataforma@demo.test', password: 'demo1234' })).error, null);
    assert.equal((await admin.auth.signInWithPassword({ email: 'admin@demo.test', password: 'demo1234' })).error, null);
    assert.equal((await platform.rpc('test_alert')).error?.message, 'email_unavailable', 'sin la dirección de la función no hay avisos');
    // Con una comprobación reciente de la web no hay nada de lo que avisar.
    sql(`insert into private.monitor (web_url, alert_url) values ('${address}', '${address}');
      insert into private.web_checks (ok, detail) values (true, 'HTTP 200')`);
    assert.equal((await admin.rpc('test_alert')).error?.message, 'not_allowed', 'administrar un centro no basta');
    assert.equal((await platform.rpc('test_alert')).error, null);
    // Si justo ahora toca la comprobación de cada 10 minutos, puede salir algún aviso más: solo se mira la prueba.
    const sent = () => sql(`select count(*) from private.alerts where kind = 'test' and sent_at is not null`) === '1';
    for (let waited = 0; !sent() && waited < 30_000; waited += 250) await new Promise((resolve) => setTimeout(resolve, 250));
    assert.ok(sent(), 'la base de datos ha llamado a la función y el aviso consta como enviado');
    assert.deepEqual(mails.filter((m) => m.subject.includes('funcionan')).map((m) => [m.to, m.subject]),
      [[['plataforma@demo.test'], 'Barzen: los avisos por correo funcionan']]);
    const { data } = await platform.rpc('platform_status').throwOnError();
    const { on, last_at } = (data as { alerts: { on: boolean; last_at: string | null } }).alerts;
    assert.deepEqual([on, !!last_at], [true, true], 'y el panel lo cuenta');
  } finally {
    sql('delete from private.monitor; delete from private.web_checks');
    edge.close();
    await Promise.all([platform.auth.signOut(), admin.auth.signOut()]);
  }
});
