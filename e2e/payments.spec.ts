/**
 * Los cobros en el navegador, con las Edge Functions de verdad y un Stripe de mentira. Las funciones
 * tienen que estar en marcha con las claves del simulador (mira el README). Las pruebas dependen de
 * la anterior, y al acabar el box queda desconectado.
 */
import { expect, test, type Page } from '@playwright/test';

import { FakeStripe } from '../supabase/tests/fake-stripe';

const FUNCTIONS = 'http://127.0.0.1:54321/functions/v1';
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).last();
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter({ visible: true }).first();

async function signIn(page: Page, email: string, path: string) {
  await page.goto('/');
  await page.getByLabel('Correo', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill('demo1234');
  await button(page, 'Entrar').click();
  await expect(page.getByRole('radio', { name: 'Mañana' }).first()).toBeVisible();
  await page.goto(path);
}

/** Como Stripe, repite un aviso que no se ha recibido bien. Si no hay manera, la prueba lo dice. */
const fake = new FakeStripe('whsec_simulador', async (body, signature) => {
  let answer = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(`${FUNCTIONS}/stripe-webhook`, { method: 'POST', body, headers: { 'Stripe-Signature': signature } });
    if (response.ok) return response.status;
    answer = `${response.status} ${await response.text()}`;
    console.warn(`stripe-webhook, intento ${attempt}: ${answer}`);
  }
  throw new Error(`stripe-webhook no acepta el aviso: ${answer}`);
});
let account = '';

/** La persona llega a la página de Stripe, paga (o no) y vuelve. */
const checkout = (page: Page, result: 'card' | 'sepa_debit' | 'cancel') =>
  page.route('https://checkout.stripe.test/**', async (route) => {
    const session = fake.objects.get(route.request().url().split('/').at(-1)!);
    if (result !== 'cancel') await fake.pay(session, result);
    await route.fulfill({ status: 302, headers: { Location: result === 'cancel' ? session.cancel_url : session.success_url } });
  }, { times: 1 });

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  // En CI están siempre. En local puede que las funciones no estén en marcha, o que usen claves de verdad.
  const signed = await fake.emit('ping', '', {}).catch(() => 0);
  test.skip(signed !== 200 && !process.env.CI, 'Las Edge Functions no están en marcha con supabase/tests/stripe.env');
  await fake.listen(4242);
});
test.afterAll(async () => {
  if (account) await fake.emit('account.application.deauthorized', account, {});
  fake.close();
});

// Si algo falla, el registro dice en qué se quedó: qué peticiones, cuánto tardaron y qué se veía.
let trail: string[];
test.beforeEach(({ page }) => {
  trail = [];
  const start = Date.now();
  const note = (what: string) => trail.push(`${String(Date.now() - start).padStart(6)} ${what}`);
  const isMain = (url: string) => /functions|stripe|payment|rest\/v1|auth\/v1/.test(url);
  page.on('request', (r) => { if (isMain(r.url())) note(`-> ${r.method()} ${r.url().slice(0, 120)}`); });
  page.on('response', (r) => { if (isMain(r.url())) note(`<- ${r.status()} ${r.url().slice(0, 120)}`); });
  page.on('requestfailed', (r) => note(`xx ${r.failure()?.errorText} ${r.url().slice(0, 120)}`));
  page.on('framenavigated', (frame) => note(`== ${frame.url()}`));
  page.on('console', (message) => note(`consola ${message.type()}: ${message.text().slice(0, 300)}`));
});
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) return;
  const seen = await page.locator('body').innerText({ timeout: 2000 }).catch(String);
  console.log(`${trail.slice(-60).join('\n')}\n--- ${page.url()}\n${seen.slice(0, 1500)}`);
});

test('un box conecta su cuenta y pone tarifas a la venta', async ({ page }) => {
  await signIn(page, 'admin@demo.test', '/manage/payments');
  await page.route('https://connect.stripe.test/**', async (route) => {
    account = route.request().url().split('/').at(-1)!;
    fake.objects.get(account).active = true;
    await route.fulfill({ status: 302, headers: { Location: 'http://localhost:8081/payment?about=account&result=ok' } });
  });
  await button(page, 'Conectar con Stripe').click();
  await expect(text(page, 'Tus socios ya pueden pagar en la app.')).toBeVisible();
  for (const name of [/^Ilimitada/, /^Bono 10/]) {
    const plan = page.getByRole('checkbox', { name }).filter({ visible: true });
    if (!(await plan.isChecked())) await plan.click();
    await expect(plan).toBeChecked();
  }
});

test('un socio paga un bono, cancela otro pago y contrata una cuota', async ({ page }) => {
  await signIn(page, 'socio10@demo.test', '/profile');
  await button(page, /^Contratar una tarifa/).click();
  await checkout(page, 'cancel');
  await button(page, /^Contratar Bono 10/).click();
  await expect(text(page, 'No se ha cobrado nada')).toBeVisible();

  await button(page, /^Contratar una tarifa/).click();
  await checkout(page, 'card');
  await button(page, /^Contratar Bono 10/).click();
  await expect(text(page, 'Pagada en la app')).toBeVisible();

  await button(page, /^Contratar una tarifa/).click();
  await checkout(page, 'sepa_debit');
  await button(page, /^Contratar Ilimitada/).click();
  await expect(text(page, /el próximo cobro, de 75 €/)).toBeVisible();
  await expect(text(page, 'Se cobrará sola')).toBeVisible();

  await button(page, 'Cancelar cuota').click();
  await button(page, 'Cancelar cuota').click(); // la confirmación
  await expect(text(page, /no se renovará/)).toBeVisible();
  await button(page, 'Volver a renovar').click();
  await expect(text(page, /el próximo cobro, de 75 €/)).toBeVisible();
});

test('la administración ve los pagos y anota uno por TPV', async ({ page }) => {
  await signIn(page, 'admin@demo.test', '/manage/payments');
  await expect(text(page, 'Alba Nieto')).toBeVisible();
  await page.goto('/manage/members');
  await page.getByText('Sara Molina').filter({ visible: true }).click();
  if (await button(page, 'Marcar sin pagar').count()) await button(page, 'Marcar sin pagar').click();
  await button(page, 'Marcar como pagada').click();
  await button(page, 'TPV').click();
  await expect(text(page, 'Pagada por TPV')).toBeVisible();
});
