/**
 * Lo que la app pide sobre cobros: `{ action, … }`. Cada acción empieza por una función SQL que se
 * llama con la sesión de quien la pide, y es la que comprueba si puede.
 */
import { AppError, asServer, asUser } from '../_shared/db.ts';
import type { Env } from '../_shared/env.ts';
import { isLive, stripe, StripeError } from '../_shared/stripe.ts';
import { cancelNow, closeCheckout, syncAccount, syncSubscription } from '../_shared/sync.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Input = { action: string; gym?: string; plan?: string; membership?: string; subscription?: string; undo?: boolean; app?: boolean };
type Account = { account: string | null; name: string; email: string };
type Ref = { account: string; portal: string | null; customer: string | null; session: string | null; subscription: string; status: string; gym: string; own: boolean };
type Checkout = {
  account: string; customer: string | null; session: string | null; profile: string; name: string; email: string;
  plan: string; membership: string | null; plan_name: string; monthly: boolean; price_cents: number; starts_at: number | null;
};

export async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const input = (await request.json()) as Input;
    const action = Object.hasOwn(actions, input.action) && actions[input.action];
    if (!action) return reply(400, { message: 'not_allowed' });
    if (!env.stripeKey || !env.webUrl) throw new AppError('payments_unavailable');
    return reply(200, await action(env, request, input));
  } catch (error) {
    if (error instanceof AppError) return reply(400, { message: error.message });
    console.error(error);
    return reply(500, { message: error instanceof StripeError ? 'stripe_failed' : 'failed' });
  }
}

/** Al salir de Stripe se vuelve a `/payment`, que en el móvil devuelve a la app. */
const backTo = (env: Env, input: Input, about: string, result = 'ok') =>
  `${env.webUrl}/payment?about=${about}&result=${result}${input.app ? '&app=1' : ''}`;

const actions: Record<string, (env: Env, request: Request, input: Input) => Promise<unknown>> = {
  /** Crea la cuenta del gimnasio, si no la tiene, y devuelve el enlace a su alta. */
  async connect(env, request, input) {
    const gym = await asUser<Account>(env, request, 'payment_account', { p_gym: input.gym });
    // Los centros de demostración se administran con un correo inventado: solo se conectan en pruebas.
    if (isLive(env) && gym.email.toLowerCase().endsWith('.test')) throw new AppError('demo_gym');
    let { account } = gym;
    if (!account) {
      const created = await stripe(env, 'POST', '/v2/core/accounts', {
        params: {
          // El gimnasio es quien vende: paga las comisiones, responde de las devoluciones y tiene su panel.
          dashboard: 'full',
          display_name: gym.name,
          contact_email: gym.email,
          defaults: { currency: 'eur', locales: ['es-ES'], responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' } },
          identity: { country: 'es' },
          configuration: { merchant: { capabilities: { card_payments: { requested: true }, sepa_debit_payments: { requested: true } } } },
        },
      });
      account = await asServer<string>(env, 'stripe_save_account', { p_gym: input.gym, p_account: created.id });
    }
    const back = backTo(env, input, 'account');
    const link = await stripe(env, 'POST', '/v2/core/account_links', {
      params: { account, use_case: { type: 'account_onboarding', account_onboarding: { refresh_url: back, return_url: back } } },
    });
    return { url: link.url };
  },

  /** Vuelve a mirar si la cuenta del gimnasio ya puede cobrar. */
  async refresh(env, request, input) {
    const { account } = await asUser<Account>(env, request, 'payment_account', { p_gym: input.gym });
    return { connected: !!account, ready: !!account && await syncAccount(env, account) };
  },

  /** Abre la página de pago de una tarifa. */
  async checkout(env, request, input) {
    const ask = () => asUser<Checkout>(env, request, 'checkout_info', { p_plan: input.plan, p_membership: input.membership });
    let info = await ask();
    const { account, monthly } = info;
    // Si la anterior se acaba de pagar, puede que esto ya no haga falta.
    if (info.session && await closeCheckout(env, account, info.session) === 'paid') info = await ask();
    const customer = info.customer
      ?? (await stripe(env, 'POST', '/v1/customers', { account, params: { name: info.name, email: info.email } })).id;
    const metadata = { profile: info.profile, plan: info.plan, membership: info.membership };
    const session = await stripe(env, 'POST', '/v1/checkout/sessions', {
      account,
      params: {
        mode: monthly ? 'subscription' : 'payment',
        customer,
        locale: 'es',
        line_items: [{
          quantity: 1,
          price_data: {
            currency: 'eur', unit_amount: info.price_cents, product_data: { name: info.plan_name },
            recurring: monthly ? { interval: 'month' } : undefined,
          },
        }],
        ...(monthly
          ? {
            subscription_data: {
              metadata,
              // El primer cobro, al acabar la mensualidad que ya tiene.
              ...(info.starts_at ? { billing_cycle_anchor: info.starts_at, proration_behavior: 'none' } : {}),
            },
          }
          : { payment_intent_data: { metadata } }),
        metadata,
        success_url: backTo(env, input, 'plan'),
        cancel_url: backTo(env, input, 'plan', 'cancelled'),
      },
    });
    const previous = await asServer<string | null>(env, 'stripe_save_customer', {
      p_profile: info.profile, p_customer: customer, p_session: session.id,
    });
    // Se ha abierto otra mientras tanto, por ejemplo desde otro dispositivo.
    if (previous && previous !== info.session) await closeCheckout(env, account, previous);
    return { url: session.url };
  },

  /** Deja de renovar al acabar el mes pagado, o lo deshace. */
  async cancel(env, request, input) {
    const find = () => asUser<Ref>(env, request, 'subscription_ref', { p_subscription: input.subscription, p_renew: !!input.undo });
    const ref = await find();
    // Una página abierta podría acabar en otra cuota además de esta.
    if (input.undo && ref.session && await closeCheckout(env, ref.account, ref.session) === 'paid') await find();
    // Con un cobro pendiente no hay mes pagado que respetar: se deja de reintentar.
    if (ref.status === 'past_due' && !input.undo) await cancelNow(env, ref.account, ref.subscription);
    else {
      await stripe(env, 'POST', `/v1/subscriptions/${ref.subscription}`, {
        account: ref.account, params: { cancel_at_period_end: !input.undo },
      });
    }
    await syncSubscription(env, ref.account, ref.subscription);
    return {};
  },

  /** La página donde un socio cambia la tarjeta o la cuenta del banco. */
  async portal(env, request, input) {
    const ref = await asUser<Ref>(env, request, 'subscription_ref', { p_subscription: input.subscription });
    if (!ref.own || !ref.customer) throw new AppError('not_allowed');
    let { portal } = ref;
    if (!portal) {
      const created = await stripe(env, 'POST', '/v1/billing_portal/configurations', {
        account: ref.account,
        params: { features: { payment_method_update: { enabled: true }, invoice_history: { enabled: false } } },
      });
      portal = created.id as string;
      await asServer(env, 'stripe_save_portal', { p_account: ref.account, p_portal: portal });
    }
    const back = backTo(env, input, 'card');
    const session = await stripe(env, 'POST', '/v1/billing_portal/sessions', {
      account: ref.account,
      params: {
        customer: ref.customer, configuration: portal, return_url: back, locale: 'es',
        flow_data: { type: 'payment_method_update', after_completion: { type: 'redirect', redirect: { return_url: back } } },
      },
    });
    return { url: session.url };
  },

  /** El gimnasio ha cobrado una tarifa en mano: que no se pueda pagar también aquí. */
  async close_checkout(env, request, input) {
    const open = await asUser<{ account: string; session: string } | null>(env, request, 'membership_checkout', { p_membership: input.membership });
    if (open) await closeCheckout(env, open.account, open.session, input.membership);
    return {};
  },

  /** Antes de borrar la cuenta de una persona: que nadie le siga cobrando. */
  async cancel_all(env, request) {
    const live = await asUser<{ account: string; subscription: string }[]>(env, request, 'my_live_subscriptions');
    for (const { account, subscription } of live) {
      await cancelNow(env, account, subscription);
      await syncSubscription(env, account, subscription);
    }
    return {};
  },
};
