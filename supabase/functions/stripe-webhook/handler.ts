/**
 * Los avisos de Stripe sobre las cuentas de los gimnasios. Si algo falla se contesta 500 y Stripe lo
 * repite durante días.
 */
import { asServer } from '../_shared/db.ts';
import type { Env } from '../_shared/env.ts';
import { isSigned, stripe, StripeError } from '../_shared/stripe.ts';
import { cancelNow, isOurs, syncAccount, syncCharge, syncInvoice, syncPayment, syncSubscription } from '../_shared/sync.ts';

export async function handle(request: Request, env: Env): Promise<Response> {
  const body = await request.text();
  if (!await isSigned(env.webhookSecret, request.headers.get('Stripe-Signature') ?? '', body)) {
    return new Response('firma no válida', { status: 400 });
  }
  const event = JSON.parse(body);
  // Los avisos de prueba llegan también a la dirección de producción.
  const live = /^(sk|rk)_live_/.test(env.stripeKey);
  if (!event.account || event.livemode !== live) return new Response('ignorado');
  try {
    await receive(env, event.account, event.type, event.data.object);
    return new Response('ok');
  } catch (error) {
    // El gimnasio lo ha borrado, o ya no da acceso a su cuenta: repetirlo no lo arregla.
    if (error instanceof StripeError && [403, 404].includes(error.status)) {
      console.warn(event.id, event.type, error.message);
      return new Response('ignorado');
    }
    console.error(event.id, event.type, error);
    return new Response('error', { status: 500 });
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function receive(env: Env, account: string, type: string, object: any) {
  if (type === 'account.application.deauthorized') await asServer(env, 'stripe_disconnect', { p_account: account });
  else if (type === 'account.updated') await syncAccount(env, account);
  else if (type.startsWith('checkout.session.')) {
    if (object.subscription) await syncSubscription(env, account, object.subscription);
    else if (object.payment_intent) await syncPayment(env, account, object.payment_intent);
  } else if (type.startsWith('customer.subscription.')) await syncSubscription(env, account, object.id);
  else if (type === 'invoice.created') await beforeRenewal(env, account, object);
  else if (type.startsWith('invoice.')) await syncInvoice(env, account, object.id);
  else if ((type === 'charge.refunded' || type.startsWith('charge.dispute.')) && object.payment_intent) {
    await syncCharge(env, account, object.payment_intent);
  }
}

/** Stripe avisa una hora antes de cobrar cada mes: es el momento de parar lo que no toca cobrar. */
async function beforeRenewal(env: Env, account: string, invoice: { id: string; billing_reason: string; parent: { subscription_details: { subscription: string; metadata: Record<string, string> | null } | null } | null }) {
  const details = invoice.parent?.subscription_details;
  if (invoice.billing_reason !== 'subscription_cycle' || !details || !isOurs(details.metadata)) return;
  const allowed = await asServer<boolean>(env, 'stripe_can_renew', { p_account: account, p_subscription: details.subscription });
  if (allowed) return syncInvoice(env, account, invoice.id);
  await stripe(env, 'POST', `/v1/invoices/${invoice.id}`, { account, params: { auto_advance: false } });
  await cancelNow(env, account, details.subscription);
  await syncSubscription(env, account, details.subscription);
}
