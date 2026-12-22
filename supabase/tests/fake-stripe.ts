/**
 * Un Stripe de mentira para las pruebas: guarda en memoria lo que crean las funciones y deja simular
 * lo que haría una persona en sus páginas. Solo imita lo que usa la app.
 */
import { createServer, type IncomingMessage } from 'node:http';

import { sign } from '../functions/_shared/stripe.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const MONTH = 30 * 86_400;
const now = () => Math.floor(Date.now() / 1000);

/** `a[b][0]=1` -> `{ a: { b: { 0: '1' } } }` */
function decodeForm(text: string) {
  const result: any = {};
  for (const [name, value] of new URLSearchParams(text)) {
    const keys = name.split(/[[\]]+/).filter(Boolean);
    const last = keys.pop()!;
    keys.reduce((at, key) => (at[key] ??= {}), result)[last] = value;
  }
  return result;
}

const read = async (request: IncomingMessage) => {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text;
};

export class FakeStripe {
  webhook: (body: string, signature: string) => Promise<number>;
  secret: string;
  objects = new Map<string, any>();
  requests: { method: string; path: string; account?: string; params: any }[] = [];
  #count = 0;
  /** Distinto en cada ejecución, para poder repetir las pruebas sobre los mismos datos. */
  #run = Date.now().toString(36);
  /** Lo que hace una persona en una página de Stripe, y la dirección a la que sale. */
  visit: (id: string) => Promise<string> = async () => { throw new Error('Nadie esperaba esta visita'); };
  #server = createServer((request, response) => {
    const page = request.url!.match(/^\/page\/(\w+)$/);
    const done = page
      ? this.visit(page[1]).then((to) => response.writeHead(302, { Location: to }).end())
      : this.#answer(request).then(([status, body]) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body)));
    done.catch((error) => response.writeHead(500).end(String(error)));
  });

  constructor(secret: string, webhook: FakeStripe['webhook']) {
    this.secret = secret;
    this.webhook = webhook;
  }

  listen = (port = 0) => new Promise<string>((done) => {
    // También desde el contenedor de las funciones.
    this.#server.listen(port, '0.0.0.0', () => done(`http://127.0.0.1:${(this.#server.address() as { port: number }).port}`));
  });
  #page = (id: string) => `http://localhost:${(this.#server.address() as { port: number }).port}/page/${id}`;
  close = () => this.#server.close();

  add(prefix: string, values: object) {
    const id = `${prefix}_${this.#run}${++this.#count}`;
    this.objects.set(id, { id, ...values });
    return this.objects.get(id);
  }

  async #answer(request: IncomingMessage): Promise<[number, any]> {
    const url = new URL(request.url!, 'http://stripe');
    const text = await read(request);
    const params = text.startsWith('{') ? JSON.parse(text) : decodeForm(text || url.search);
    const account = request.headers['stripe-account'] as string | undefined;
    const method = request.method!;
    this.requests.push({ method, path: url.pathname, account, params });
    const [, , ...path] = url.pathname.split('/');
    const missing: [number, any] = [404, { error: { code: 'resource_missing', message: url.pathname } }];

    if (path[0] === 'core') {
      if (path[1] === 'account_links') return [200, { url: this.#page(params.account) }];
      if (method === 'POST') return [200, this.add('acct', { active: false })];
      const found = this.objects.get(path[2]);
      return found ? [200, { id: found.id, configuration: { merchant: { capabilities: { card_payments: { status: found.active ? 'active' : 'pending' } } } } }] : missing;
    }
    if (path[0] === 'disputes') {
      return [200, { data: [...this.objects.values()].filter((o) => o.object === 'dispute' && o.payment_intent === params.payment_intent) }];
    }
    if (path[0] === 'billing_portal') {
      return [200, path[1] === 'sessions' ? { url: this.#page(params.customer) } : this.add('bpc', {})];
    }
    if (path[0] === 'customers') return [200, this.add('cus', { account, ...params })];
    if (path[0] === 'checkout' && !path[2]) {
      const session = this.add('cs', { account, status: 'open', ...params });
      session.url = this.#page(session.id);
      return [200, session];
    }

    // Todo lo demás ya existe, y es de una cuenta: las demás no lo ven.
    const found = this.objects.get(path[0] === 'checkout' ? path[2] : path[1]);
    if (!found || found.account !== account) return missing;
    if (path[3] === 'expire') {
      if (found.status !== 'open') return [400, { error: { code: '', message: 'ya no está abierta' } }];
      found.status = 'expired';
    } else if (method === 'DELETE') {
      found.status = 'canceled';
    } else if (method === 'POST') {
      for (const [key, value] of Object.entries(params)) found[key] = value === 'true' ? true : value === 'false' ? false : value;
    }
    return [200, found];
  }

  /** Manda un aviso firmado, como Stripe. */
  async emit(type: string, account: string, object: any, livemode = false) {
    const body = JSON.stringify({ id: `evt_${++this.#count}`, type, account, livemode, data: { object } });
    const time = String(now());
    return this.webhook(body, `t=${time},v1=${await sign(this.secret, time, body)}`);
  }

  intent(account: string, status: string, method: string, amount: number, metadata: object = {}) {
    return this.add('pi', { account, status, amount, metadata, payment_method: { type: method }, latest_charge: { amount_refunded: 0 } });
  }

  /** Alguien paga en la página de Stripe. Con `sepa_debit`, el dinero tarda en confirmarse. */
  async pay(session: any, method = 'card') {
    const done = method === 'sepa_debit' ? 'processing' : 'succeeded';
    if (session.status !== 'open') throw new Error('La página de pago está cerrada');
    session.status = 'complete';
    const price = session.line_items[0].price_data;
    if (session.mode === 'payment') {
      session.payment_intent = this.intent(session.account, done, method, Number(price.unit_amount), session.payment_intent_data.metadata).id;
      await this.emit('checkout.session.completed', session.account, session);
      return { session, intent: this.objects.get(session.payment_intent) };
    }
    const anchor = Number(session.subscription_data.billing_cycle_anchor ?? 0);
    const subscription = this.add('sub', {
      account: session.account, status: 'active', cancel_at_period_end: false, cancel_at: null, metadata: session.subscription_data.metadata,
      items: { data: [{ current_period_end: anchor || now() + MONTH, price: { unit_amount: Number(price.unit_amount) } }] },
    });
    session.subscription = subscription.id;
    if (anchor) {
      await this.emit('checkout.session.completed', session.account, session);
      return { session, subscription };
    }
    const invoice = this.invoice(subscription, 'subscription_create', now(), done === 'succeeded' ? 'paid' : 'open', done, method);
    // Stripe no garantiza el orden.
    await this.emit(done === 'succeeded' ? 'invoice.paid' : 'invoice.finalized', session.account, invoice);
    await this.emit('checkout.session.completed', session.account, session);
    return { session, subscription, invoice };
  }

  invoice(subscription: any, reason: string, from: number, status: string, intent: string | null, method = 'card') {
    const amount = subscription.items.data[0].price.unit_amount;
    const payments = intent ? [{ is_default: true, payment: { payment_intent: this.intent(subscription.account, intent, method, amount).id } }] : [];
    return this.add('in', {
      account: subscription.account, status, billing_reason: reason, attempted: !!intent, total: amount, payments: { data: payments },
      parent: { subscription_details: { subscription: subscription.id, metadata: subscription.metadata } },
      lines: { data: [{ period: { start: from, end: from + MONTH } }] },
    });
  }

  /** Empieza el mes siguiente: Stripe prepara el cobro y avisa una hora antes de hacerlo. */
  async renew(subscription: any) {
    const item = subscription.items.data[0];
    const from = item.current_period_end;
    item.current_period_end = from + MONTH;
    const invoice = this.invoice(subscription, 'subscription_cycle', from, 'draft', null);
    await this.emit('customer.subscription.updated', subscription.account, subscription);
    await this.emit('invoice.created', subscription.account, invoice);
    return invoice;
  }

  /** Intenta el cobro de un mes que ya estaba preparado. */
  async charge(invoice: any, result: 'succeeded' | 'processing' | 'requires_payment_method', method = 'card') {
    const subscription = this.objects.get(invoice.parent.subscription_details.subscription);
    const intent = this.objects.get(invoice.payments.data[0]?.payment.payment_intent) ?? this.intent(invoice.account, result, method, invoice.total);
    intent.status = result;
    Object.assign(invoice, {
      status: result === 'succeeded' ? 'paid' : 'open', attempted: true,
      payments: { data: [{ is_default: true, payment: { payment_intent: intent.id } }] },
    });
    subscription.status = result === 'requires_payment_method' ? 'past_due' : 'active';
    await this.emit(result === 'succeeded' ? 'invoice.paid' : result === 'processing' ? 'invoice.updated' : 'invoice.payment_failed', invoice.account, invoice);
    await this.emit('customer.subscription.updated', invoice.account, subscription);
    return intent;
  }
}
