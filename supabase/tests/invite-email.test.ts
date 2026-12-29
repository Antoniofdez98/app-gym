/** El correo de las invitaciones: la Edge Function contra la base de datos local y un Resend de mentira. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { compose, handle, type InviteEnv } from '../functions/invite-email/handler.ts';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const GYM = '00000000-0000-4000-9000-000000000001';

let mails: { to: string[]; subject: string; html: string; text: string }[] = [];
let answer = { status: 200, body: {} as object };
const resend = createServer((request, response) => {
  let body = '';
  request.on('data', (part) => { body += part; });
  request.on('end', () => {
    assert.equal(request.headers.authorization, 'Bearer re_x');
    mails.push(JSON.parse(body));
    response.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.body));
  });
});
const env: InviteEnv = {
  supabaseUrl: url, secretKey: '', stripeKey: '', stripeUrl: '', webhookSecret: '', webUrl: 'https://web.test', resendKey: 're_x', resendUrl: '',
};
const login = async (name: string) => {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  assert.equal((await client.auth.signInWithPassword({ email: `${name}@demo.test`, password: 'demo1234' })).error, null);
  return client;
};
let admin: Awaited<ReturnType<typeof login>>;
let coach: typeof admin;
const email = () => `inv${Math.random().toString(36).slice(2)}@demo.test`;
const invite = async (to: string) => (await admin.rpc('invite_member', { p_gym: GYM, p_email: to }).throwOnError()).data as string;
async function send(token: unknown, who = admin, using = env) {
  const session = (await who.auth.getSession()).data.session!;
  const response = await handle(new Request('http://x', {
    method: 'POST', body: JSON.stringify({ token }), headers: { apikey: key, Authorization: `Bearer ${session.access_token}` },
  }), using);
  return `${response.status} ${((await response.json()) as { message?: string }).message ?? ''}`.trim();
}

before(async () => {
  await new Promise<void>((done) => resend.listen(0, '127.0.0.1', done));
  env.resendUrl = `http://127.0.0.1:${(resend.address() as AddressInfo).port}`;
  [admin, coach] = await Promise.all([login('admin'), login('coach')]);
});
after(() => { resend.close(); });
beforeEach(() => { mails = []; answer = { status: 200, body: {} }; });

test('llega a quien se ha invitado, con su enlace', async () => {
  const to = email();
  const token = await invite(to);
  assert.equal(await send(token), '200');
  assert.deepEqual(mails.map((m) => m.to), [[to]]);
  assert.ok(mails[0].html.includes(`href="https://web.test/invite/${token}"`) && mails[0].text.includes(`https://web.test/invite/${token}`));
  assert.equal(await send(token), '400 email_already_sent');
  assert.equal(mails.length, 1);
});

test('no sale nada si no se puede', async () => {
  const token = await invite(email());
  assert.equal(await send(token, coach), '400 not_allowed');
  assert.equal(await send('a'.repeat(48)), '400 invite_not_found');
  assert.equal(await send('"><script>'), '400 invite_not_found');
  assert.equal(await send(token, admin, { ...env, resendKey: '' }), '400 email_unavailable');
  assert.equal(mails.length, 0);
});

test('si Resend falla, se dice', async () => {
  answer = { status: 429, body: { name: 'daily_quota_exceeded' } };
  assert.equal(await send(await invite(email())), '400 email_limit');
  answer = { status: 500, body: { name: 'application_error' } };
  assert.equal(await send(await invite(email())), '400 email_failed');
  assert.equal(await send(await invite(email()), admin, { ...env, resendUrl: 'http://127.0.0.1:1' }), '500 email_failed');
});

test('el nombre del centro no puede meter nada en el correo', () => {
  const mail = compose({ to: 'a@b.es', gym: '<img src=x>\n"Box"', admin: true }, 'https://web.test/invite/1');
  assert.ok(!mail.html.includes('<img') && !mail.subject.includes('\n'));
});
