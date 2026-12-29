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
  await expect(page.getByRole('radiogroup', { name: 'Día' }).first()).toBeVisible();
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

/** Qué hará la persona cuando llegue a la página de pago: pagar o volver sin hacerlo. */
const checkout = (result: 'card' | 'sepa_debit' | 'cancel') => {
  fake.visit = async (id) => {
    const session = fake.objects.get(id);
    if (result === 'cancel') return session.cancel_url;
    await fake.pay(session, result);
    return session.success_url;
  };
};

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

test('un box conecta su cuenta y pone tarifas a la venta', async ({ page }) => {
  await signIn(page, 'admin@demo.test', '/manage/payments');
  fake.visit = async (id) => {
    account = id;
    fake.objects.get(id).active = true;
    return 'http://localhost:8081/payment?about=account&result=ok';
  };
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
  checkout('cancel');
  await button(page, /^Contratar Bono 10/).click();
  await expect(text(page, 'No se ha cobrado nada')).toBeVisible();

  await button(page, /^Contratar una tarifa/).click();
  checkout('card');
  await button(page, /^Contratar Bono 10/).click();
  await expect(text(page, 'Pagada en la app')).toBeVisible();

  await button(page, /^Contratar una tarifa/).click();
  checkout('sepa_debit');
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
  // Al repetir las pruebas sin volver a los datos iniciales, ya está pagada. Se espera a ver cuál de los dos botones sale.
  const paid = button(page, 'Marcar sin pagar');
  await expect(paid.or(button(page, 'Marcar como pagada')).first()).toBeVisible();
  if (await paid.count()) await paid.click();
  await button(page, 'Marcar como pagada').click();
  await button(page, 'TPV').click();
  await expect(text(page, 'Pagada por TPV')).toBeVisible();
});

test('al volver de Stripe con la sesión cerrada se llega a la entrada', async ({ page }) => {
  await page.goto('/payment?about=account&result=ok');
  await expect(button(page, 'Entrar')).toBeVisible();
});
