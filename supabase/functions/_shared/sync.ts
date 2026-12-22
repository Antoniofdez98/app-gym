/**
 * Lleva a la base de datos el estado de algo en Stripe. Siempre se vuelve a leer: los avisos pueden
 * llegar repetidos, tarde o desordenados.
 */
import { asServer } from './db.ts';
import type { Env } from './env.ts';
import { stripe } from './stripe.ts';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Un identificador nuestro en los metadatos; null si no está o no lo es. */
const id = (value: unknown) => (typeof value === 'string' && UUID.test(value) ? value : null);

/** ¿Lo creó esta app? El gimnasio puede usar su cuenta de Stripe para otras cosas. */
export const isOurs = (metadata: Record<string, string> | null) => !!id(metadata?.profile) && !!id(metadata?.plan);

export async function syncAccount(env: Env, account: string) {
  const { configuration } = await stripe(env, 'GET', `/v2/core/accounts/${account}`, { params: { include: ['configuration.merchant'] } });
  const ready = configuration?.merchant?.capabilities?.card_payments?.status === 'active';
  await asServer(env, 'stripe_set_ready', { p_account: account, p_ready: ready });
  return ready;
}

/** Devuelve la suscripción, o null si no es de esta app. */
export async function syncSubscription(env: Env, account: string, subscription: string) {
  const s = await stripe(env, 'GET', `/v1/subscriptions/${subscription}`, { account });
  if (!isOurs(s.metadata)) return null;
  const item = s.items.data[0];
  await asServer(env, 'stripe_sync_subscription', {
    p_account: account, p_subscription: s.id, p_profile: s.metadata.profile, p_plan: s.metadata.plan,
    p_status: s.status,
    // Desde el panel de Stripe se puede elegir también una fecha de fin.
    p_ending: s.cancel_at_period_end || !!s.cancel_at,
    p_period_end: item.current_period_end, p_price: item.price.unit_amount,
  });
  return s;
}

/** Cancela ya, sin esperar a fin de mes. No devuelve lo cobrado. */
export async function cancelNow(env: Env, account: string, subscription: string) {
  await stripe(env, 'DELETE', `/v1/subscriptions/${subscription}`, { account }).catch((error) => {
    // Ya estaba cancelada, o el gimnasio la borró.
    if (error.status !== 404) throw error;
  });
}

const readIntent = async (env: Env, account: string, intent: string) => {
  const p = await stripe(env, 'GET', `/v1/payment_intents/${intent}`, { account, params: { expand: ['payment_method'] } });
  const status = p.status === 'succeeded' ? 'paid' : p.status === 'processing' ? 'processing' : 'failed';
  return { ...p, state: status, method: p.payment_method?.type ?? null };
};

export async function syncInvoice(env: Env, account: string, invoice: string) {
  const i = await stripe(env, 'GET', `/v1/invoices/${invoice}`, { account, params: { expand: ['payments'] } });
  const subscription = i.parent?.subscription_details?.subscription;
  // Solo los cobros mensuales: el gimnasio puede hacer otros ajustes desde su panel.
  if (!subscription || !['subscription_create', 'subscription_cycle'].includes(i.billing_reason)) return;
  if (!await syncSubscription(env, account, subscription)) return;

  const payments = i.payments?.data ?? [];
  const last = payments.find((p: { is_default: boolean }) => p.is_default) ?? payments.at(-1);
  const intent = last?.payment?.payment_intent ? await readIntent(env, account, last.payment.payment_intent) : null;
  const status = i.status === 'paid' ? 'paid'
    : i.status === 'draft' || (i.status === 'open' && !i.attempted) ? 'draft'
      : i.status === 'open' && intent?.state === 'processing' ? 'processing' : 'failed';
  const { period } = i.lines.data[0];
  await asServer(env, 'stripe_sync_invoice', {
    p_account: account, p_subscription: subscription, p_invoice: i.id, p_intent: intent?.id ?? null, p_status: status,
    p_first: i.billing_reason === 'subscription_create', p_amount: i.total, p_method: intent?.method ?? null,
    p_from: period.start, p_to: period.end,
  });
}

/** Un pago suelto: un bono o una tarifa pendiente. */
export async function syncPayment(env: Env, account: string, intent: string) {
  const p = await readIntent(env, account, intent);
  if (!isOurs(p.metadata)) return;
  await asServer(env, 'stripe_sync_payment', {
    p_account: account, p_intent: p.id, p_profile: p.metadata.profile, p_plan: p.metadata.plan,
    p_membership: id(p.metadata.membership), p_status: p.state, p_amount: p.amount, p_method: p.method,
  });
}

/** Devoluciones y reclamaciones al banco. */
export async function syncCharge(env: Env, account: string, intent: string) {
  const p = await stripe(env, 'GET', `/v1/payment_intents/${intent}`, { account, params: { expand: ['latest_charge'] } });
  const disputes = await stripe(env, 'GET', '/v1/disputes', { account, params: { payment_intent: intent } });
  await asServer(env, 'stripe_sync_charge', {
    p_account: account, p_intent: intent, p_refunded: p.latest_charge?.amount_refunded ?? 0,
    // Las «warning» son consultas del banco, que aún no ha retirado el dinero.
    p_disputed: disputes.data.some((d: { status: string }) => d.status === 'lost' || /^(needs_response|under_review)$/.test(d.status)),
  });
}

/**
 * Cierra una página de pago para que nadie pague en ella. Si ya se había pagado, lo apunta sin
 * esperar al aviso de Stripe y devuelve «paid». Con `membership`, solo si es la de esa tarifa.
 */
export async function closeCheckout(env: Env, account: string, session: string, membership?: string): Promise<'closed' | 'paid'> {
  const path = `/v1/checkout/sessions/${session}`;
  // Pasa si el gimnasio ha cambiado de cuenta de Stripe: esa página ya no existe para él.
  const read = () => stripe(env, 'GET', path, { account }).catch((error) => {
    if (error.status === 404) return null;
    throw error;
  });
  let s = await read();
  if (!s || (membership && s.metadata?.membership !== membership)) return 'closed';
  if (s.status === 'open') {
    try {
      await stripe(env, 'POST', `${path}/expire`, { account });
      return 'closed';
    } catch (error) {
      // Se ha pagado justo ahora.
      s = await read();
      if (s?.status === 'open') throw error;
    }
  }
  if (s?.status !== 'complete') return 'closed';
  if (s.subscription) await syncSubscription(env, account, s.subscription);
  else if (s.payment_intent) await syncPayment(env, account, s.payment_intent);
  return 'paid';
}
