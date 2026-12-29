/**
 * Los cobros de punta a punta: las Edge Functions contra la base de datos local y un Stripe de
 * mentira. Usa los datos de demostración y los modifica: `npx supabase db reset` los devuelve.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, test } from 'node:test';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { Env } from '../functions/_shared/env.ts';
import { encodeForm, isSigned, sign } from '../functions/_shared/stripe.ts';
import { handle as payments } from '../functions/payments/handler.ts';
import { handle as webhook } from '../functions/stripe-webhook/handler.ts';
import { FakeStripe } from './fake-stripe.ts';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
// La clave pública de toda instalación local de Supabase. La secreta se le pide a ella.
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const secretKey = process.env.SUPABASE_SECRET_KEY ?? (JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }),
) as { SECRET_KEY: string }).SECRET_KEY;

const GYM = '00000000-0000-4000-9000-000000000001';
const NORTE = '00000000-0000-4000-9000-000000000002';
const UNLIMITED = '00000000-0000-4000-b000-000000000001';
const PACK = '00000000-0000-4000-b000-000000000003';

const env: Env = { supabaseUrl: url, secretKey, stripeKey: 'sk_test_x', stripeUrl: '', webhookSecret: 'whsec_x', webUrl: 'http://localhost:8081' };
const fake = new FakeStripe(env.webhookSecret, async (body, signature) =>
  (await webhook(new Request('http://x', { method: 'POST', body, headers: { 'Stripe-Signature': signature } }), env)).status);
const server = createClient(url, secretKey, { auth: { persistSession: false } });

const people: Record<string, SupabaseClient> = {};
const ids: Record<string, string> = {};
let account = '';

async function call(who: string, input: object) {
  const token = (await people[who].auth.getSession()).data.session!.access_token;
  const response = await payments(new Request('http://x', {
    method: 'POST', body: JSON.stringify(input), headers: { apikey: key, Authorization: `Bearer ${token}` },
  }), env);
  return (await response.json()) as { url?: string; message?: string; ready?: boolean };
}
/** Abre la página de pago y devuelve la sesión que se ha creado en Stripe. */
async function open(who: string, input: object) {
  const { url: page, message } = await call(who, { action: 'checkout', ...input });
  assert.ok(page, message);
  return fake.objects.get(page.split('/').at(-1)!);
}
const memberships = async (who: string) => (await people[who].rpc('get_memberships', { p_profile: ids[who] }).throwOnError()).data!;
/** Lo que ve la administración de alguien: «unpaid», «ending»… */
const tasks = async (who: string) => (await people.admin.rpc('get_pending_tasks', { p_gym: GYM }).throwOnError()).data!
  .filter((t: { profile_id: string }) => t.profile_id === ids[who]).map((t: { kind: string }) => t.kind);
const paid = async (who: string) => (await people[who].from('payments').select('status, method, amount_cents').eq('profile_id', ids[who])
  .order('created_at').throwOnError()).data!.map((p) => `${p.status} ${p.method} ${p.amount_cents}`);
const subscription = async (who: string) => (await people[who].from('subscriptions').select('id, status, ending').eq('profile_id', ids[who])
  .order('renews_on', { ascending: false }).throwOnError()).data![0];
/** Deja a alguien sin tarifas, para que lo primero que contrate empiece hoy. */
async function clear(who: string) {
  await server.from('bookings').delete().eq('profile_id', ids[who]).throwOnError();
  await server.from('memberships').delete().eq('profile_id', ids[who]).throwOnError();
}

before(async () => {
  env.stripeUrl = await fake.listen();
  await Promise.all(['admin', 'coach', 'atleta', ...[1, 2, 3, 5, 6, 7, 8].map((n) => `socio${n}`)].map(async (name) => {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: `${name}@demo.test`, password: 'demo1234' });
    assert.equal(error, null, name);
    people[name] = client;
    ids[name] = (await client.from('profiles').select('id').eq('gym_id', GYM).eq('user_id', data.user!.id).single().throwOnError()).data!.id;
  }));
  await server.from('plans').update({ online: true }).eq('gym_id', GYM).throwOnError();
});
after(() => fake.close());

test('la firma y el formato de Stripe', async () => {
  assert.equal(encodeForm({ a: { b: [1, { c: 'ñ&' }] }, d: undefined, e: false }), 'a%5Bb%5D%5B0%5D=1&a%5Bb%5D%5B1%5D%5Bc%5D=%C3%B1%26&e=false');
  const time = 1_800_000_000;
  const good = await sign('s', String(time), '{}');
  const check = (header: string, at = time, secret = 's') => isSigned(secret, header, '{}', at * 1000);
  assert.equal(await check(`t=${time},v1=nada,v1=${good}`), true);
  assert.equal(await check(`t=${time},v1=${good}`, time + 301), false, 'caducada');
  assert.equal(await check(`t=${time + 1},v1=${good}`), false, 'otra hora');
  assert.equal(await check(''), false);
  assert.equal(await check(`t=${time},v1=${await sign('', String(time), '{}').catch(() => '')}`, time, ''), false, 'sin secreto configurado');
});

test('un gimnasio conecta su cuenta', async () => {
  assert.equal((await call('coach', { action: 'connect', gym: GYM })).message, 'not_allowed');
  assert.equal((await call('admin', { action: 'connect', gym: NORTE })).message, 'not_allowed');
  assert.equal((await call('admin', { action: 'toString' })).message, 'not_allowed');
  assert.equal((await call('atleta', { action: 'checkout', plan: PACK })).message, 'payments_unavailable');
  env.stripeKey = 'sk_live_x';
  assert.equal((await call('admin', { action: 'connect', gym: GYM })).message, 'demo_gym', 'un centro de demostración, con la clave real');
  env.stripeKey = 'sk_test_x';
  account = (await call('admin', { action: 'connect', gym: GYM })).url!.split('/').at(-1)!;
  await call('admin', { action: 'connect', gym: GYM });
  assert.equal(fake.requests.filter((r) => r.path === '/v2/core/accounts').length, 1, 'no crea otra');
  assert.equal((await call('admin', { action: 'refresh', gym: GYM })).ready, false);
  fake.objects.get(account).active = true;
  assert.equal(await fake.emit('account.updated', account, {}), 200);
  assert.equal((await people.atleta.from('gyms').select('online_payments').eq('id', GYM).single()).data!.online_payments, true);
});

test('un bono con tarjeta, y un aviso repetido', async () => {
  await clear('socio1');
  const { session } = await fake.pay(await open('socio1', { plan: PACK }));
  await fake.emit('checkout.session.completed', account, session);
  const [pack, ...rest] = await memberships('socio1');
  assert.deepEqual([pack.kind, pack.credits, pack.paid, pack.paid_with, rest.length], ['pack', 10, true, 'online', 0]);
  assert.deepEqual(await paid('socio1'), ['paid card 8000']);
});

test('no acepta avisos sin firma, de producción ni de otro gimnasio', async () => {
  const response = await webhook(new Request('http://x', { method: 'POST', body: '{}' }), env);
  assert.equal(response.status, 400);
  const stranger = fake.add('acct', {}).id;
  const forged = fake.intent(stranger, 'succeeded', 'card', 1, { profile: ids.socio2, plan: PACK });
  const count = (await memberships('socio2')).length;
  await fake.emit('checkout.session.completed', stranger, { payment_intent: forged.id });
  const other = fake.intent(account, 'succeeded', 'card', 1, { profile: ids.socio2, plan: PACK });
  await fake.emit('checkout.session.completed', account, { payment_intent: other.id }, true);
  assert.equal((await memberships('socio2')).length, count);
});

test('paga en la app una tarifa que el gimnasio le asignó', async () => {
  await clear('socio2');
  const { data: assigned } = await people.admin.rpc('assign_membership', {
    p_profile: ids.socio2, p_plan: UNLIMITED, p_starts_on: new Date().toISOString().slice(0, 10), p_paid: false,
  });
  assert.ok((await tasks('socio2')).includes('unpaid'));
  assert.equal((await call('socio3', { action: 'checkout', membership: assigned })).message, 'not_allowed');
  await fake.pay(await open('socio2', { membership: assigned }), 'bizum');
  const all = await memberships('socio2');
  assert.deepEqual([all.length, all[0].paid, (await tasks('socio2')).includes('unpaid')], [1, true, false]);
  assert.equal((await call('socio2', { action: 'checkout', membership: assigned })).message, 'already_paid');
});

test('quien ya tiene mensualidad empieza a pagar cuando acaba', async () => {
  const [current] = await memberships('atleta');
  const first = await open('atleta', { plan: UNLIMITED });
  const session = await open('atleta', { plan: UNLIMITED });
  assert.equal(first.status, 'expired', 'cierra la página de pago anterior');
  assert.equal(session.subscription_data.proration_behavior, 'none');
  await fake.pay(session);
  let [next] = await memberships('atleta');
  assert.ok(next.starts_on > current.ends_on);
  assert.deepEqual([next.paid, next.renews, next.online_status], [false, true, null]);
  assert.deepEqual(await paid('atleta'), []);
  assert.ok(!(await tasks('atleta')).includes('unpaid'));
  assert.equal((await call('atleta', { action: 'checkout', plan: UNLIMITED })).message, 'already_subscribed');

  const sub = await subscription('atleta');
  assert.equal((await call('socio1', { action: 'cancel', subscription: sub.id })).message, 'subscription_not_found');
  await call('atleta', { action: 'cancel', subscription: sub.id });
  [next] = await memberships('atleta');
  assert.equal(next.id, current.id, 'retira la del mes que ya no se cobrará');
  assert.equal((await subscription('atleta')).ending, true);
  await call('atleta', { action: 'cancel', subscription: sub.id, undo: true });
  assert.equal((await memberships('atleta'))[0].renews, true);
});

test('nadie paga dos veces lo mismo', async () => {
  // Dos páginas a la vez: queda una.
  await clear('socio1');
  const pages = await Promise.all([open('socio1', { plan: UNLIMITED }), open('socio1', { plan: UNLIMITED })]);
  assert.deepEqual(pages.map((p) => p.status).sort(), ['expired', 'open']);
  const { subscription: first } = await fake.pay(pages.find((p) => p.status === 'open'));

  // Cancela, contrata otra y quiere recuperar la primera.
  const id = (await subscription('socio1')).id;
  await call('socio1', { action: 'cancel', subscription: id });
  const next = await open('socio1', { plan: UNLIMITED });
  assert.deepEqual(await call('socio1', { action: 'cancel', subscription: id, undo: true }), {});
  assert.equal(next.status, 'expired', 'recuperarla cierra la página de la otra');
  await call('socio1', { action: 'cancel', subscription: id });
  await fake.pay(await open('socio1', { plan: UNLIMITED }));
  assert.equal((await call('socio1', { action: 'cancel', subscription: id, undo: true })).message, 'other_subscription');
  assert.equal(first.cancel_at_period_end, true);

  // Ha pagado, pero el aviso de Stripe aún no ha llegado.
  await clear('socio2');
  const assign = async () => (await people.admin.rpc('assign_membership', {
    p_profile: ids.socio2, p_plan: UNLIMITED, p_starts_on: new Date().toISOString().slice(0, 10), p_paid: false,
  }).throwOnError()).data as string;
  let membership = await assign();
  const late = await open('socio2', { membership });
  late.status = 'complete';
  late.payment_intent = fake.intent(account, 'succeeded', 'card', 7500, late.payment_intent_data.metadata).id;
  assert.equal((await call('socio2', { action: 'checkout', membership })).message, 'already_paid');

  // El gimnasio lo cobra en mano con la página abierta.
  membership = await assign();
  const page = await open('socio2', { membership });
  assert.equal((await call('socio3', { action: 'close_checkout', membership })).message, 'not_allowed');
  assert.equal((await call('coach', { action: 'close_checkout', membership })).message, 'not_allowed');
  await call('admin', { action: 'close_checkout', membership: id });
  assert.equal(page.status, 'open');
  await call('admin', { action: 'close_checkout', membership });
  assert.equal(page.status, 'expired');
});

test('una suscripción se renueva, falla, se recupera y se acaba', async () => {
  await clear('socio3');
  const { subscription: sub } = await fake.pay(await open('socio3', { plan: UNLIMITED }));
  let all = await memberships('socio3');
  assert.deepEqual(all.map((m: { paid: boolean; renews: boolean }) => [m.paid, m.renews]), [[false, true], [true, false]]);
  assert.deepEqual(await paid('socio3'), ['paid card 7500']);

  const second = await fake.renew(sub);
  all = await memberships('socio3');
  assert.deepEqual(all.map((m: { renews: boolean }) => m.renews), [true, true, false], 'ya se puede reservar el mes siguiente');
  await fake.charge(second, 'requires_payment_method');
  all = await memberships('socio3');
  assert.equal(all.find((m: { online_status: string }) => m.online_status === 'failed')?.paid, false);
  assert.ok((await tasks('socio3')).includes('unpaid'));
  await fake.charge(second, 'succeeded');
  assert.deepEqual(await paid('socio3'), ['paid card 7500', 'paid card 7500'], 'es el mismo cobro');
  assert.ok(!(await tasks('socio3')).includes('unpaid'));

  await fake.charge(await fake.renew(sub), 'requires_payment_method');
  assert.equal((await subscription('socio3')).status, 'past_due');
  await call('socio3', { action: 'cancel', subscription: (await subscription('socio3')).id });
  assert.equal((await subscription('socio3')).status, 'canceled');
  all = await memberships('socio3');
  assert.deepEqual(all.map((m: { paid: boolean }) => m.paid), [true, true], 'solo quedan los meses pagados');
});

test('una domiciliación: entra al momento y sale si el banco la rechaza', async () => {
  await clear('socio5');
  const { intent } = await fake.pay(await open('socio5', { plan: PACK }), 'sepa_debit');
  assert.deepEqual((await memberships('socio5')).map((m: { paid: boolean; online_status: string }) => [m.paid, m.online_status]), [[false, 'processing']]);
  assert.ok(!(await tasks('socio5')).includes('unpaid'));
  intent.status = 'requires_payment_method';
  await fake.emit('checkout.session.async_payment_failed', account, { payment_intent: intent.id });
  assert.deepEqual(await memberships('socio5'), []);

  const { subscription: sub, invoice } = await fake.pay(await open('socio5', { plan: UNLIMITED }), 'sepa_debit');
  assert.equal((await memberships('socio5')).length, 2);
  await fake.charge(invoice, 'succeeded', 'sepa_debit');
  assert.deepEqual(await paid('socio5'), ['failed sepa_debit 8000', 'paid sepa_debit 7500']);

  // El socio la devuelve en su banco: la tarifa vuelve a estar pendiente.
  const charge = { payment_intent: invoice.payments.data[0].payment.payment_intent };
  fake.add('dp', { object: 'dispute', status: 'lost', ...charge });
  await fake.emit('charge.dispute.created', account, charge);
  assert.equal((await paid('socio5'))[1], 'disputed sepa_debit 7500');
  assert.ok((await tasks('socio5')).includes('unpaid'));
  await fake.emit('invoice.paid', account, invoice);
  assert.equal((await paid('socio5'))[1], 'disputed sepa_debit 7500', 'un aviso atrasado no la da por cobrada');
  assert.equal(sub.status, 'active');
});

test('el gimnasio devuelve un pago', async () => {
  await clear('socio6');
  const { intent } = await fake.pay(await open('socio6', { plan: PACK }));
  intent.latest_charge.amount_refunded = 3000;
  await fake.emit('charge.refunded', account, { payment_intent: intent.id });
  assert.equal((await memberships('socio6'))[0].paid, true, 'una parte');
  intent.latest_charge.amount_refunded = 8000;
  await fake.emit('charge.refunded', account, { payment_intent: intent.id });
  const [pack] = await memberships('socio6');
  assert.deepEqual([pack.paid, pack.online_status, (await tasks('socio6')).includes('unpaid')], [false, 'refunded', false]);
});

test('a quien se bloquea no se le cobra otro mes', async () => {
  await clear('socio7');
  const { subscription: sub } = await fake.pay(await open('socio7', { plan: UNLIMITED }));
  const status = (p_status: string) => people.admin.rpc('update_member', { p_profile: ids.socio7, p_role: 'athlete', p_status }).throwOnError();
  await status('blocked');
  const invoice = await fake.renew(sub);
  await status('active');
  assert.deepEqual([sub.status, invoice.auto_advance, (await subscription('socio7')).status], ['canceled', false, 'canceled']);
});

test('borrar la cuenta exige dejar de cobrar', async () => {
  await clear('socio8');
  const { subscription: sub } = await fake.pay(await open('socio8', { plan: UNLIMITED }));
  assert.equal((await people.socio8.rpc('delete_my_account')).error!.message, 'subscription_active');
  await call('socio8', { action: 'cancel_all' });
  assert.equal(sub.status, 'canceled');
  assert.equal((await people.socio8.rpc('delete_my_account')).error, null);
  const { data } = await people.admin.from('payments').select('amount_cents').is('profile_id', null).eq('gym_id', GYM);
  assert.ok(data!.length > 0, 'el cobro queda, sin nombre');
});

test('si el gimnasio desconecta su cuenta, se deja de contar con sus cobros', async () => {
  await clear('socio5');
  await fake.pay(await open('socio5', { plan: PACK }), 'sepa_debit');
  assert.ok(!(await tasks('socio5')).includes('unpaid'));
  await fake.emit('account.application.deauthorized', account, {});
  assert.equal((await subscription('atleta')).status, 'disconnected');
  assert.ok(!(await memberships('atleta')).some((m: { renews: boolean }) => m.renews));
  assert.ok((await paid('socio5')).includes('unknown sepa_debit 8000'), 'no se sabrá si el banco lo cobró');
  assert.ok((await tasks('socio5')).includes('unpaid'), 'el gimnasio tiene que mirarlo');
  assert.equal((await call('atleta', { action: 'checkout', plan: PACK })).message, 'payments_unavailable');
});
