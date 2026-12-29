import type { Env } from './env.ts';

/** La forma de los objetos de Stripe depende de esta versión: al cambiarla, revisa `sync.ts`. */
const VERSION = '2026-12-16.endive';

/** Si la clave es de las que cobran de verdad. */
export const isLive = (env: Env) => /^(sk|rk)_live_/.test(env.stripeKey);

export class StripeError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(`Stripe: ${status} ${code} ${message}`);
    this.status = status;
    this.code = code;
  }
}

/** `{ a: { b: [1] } }` -> `a[b][0]=1`, como lo pide la API v1. */
export function encodeForm(values: object, prefix = ''): string {
  return Object.entries(values).flatMap(([key, value]) => {
    const name = prefix ? `${prefix}[${key}]` : key;
    if (value === undefined || value === null) return [];
    if (typeof value === 'object') return encodeForm(value, name) || [];
    return `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`;
  }).join('&');
}

type Options = { account?: string; params?: object };

/** Una petición a Stripe. Con `account`, en nombre de la cuenta de un gimnasio. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function stripe(env: Env, method: 'GET' | 'POST' | 'DELETE', path: string, { account, params = {} }: Options = {}): Promise<any> {
  const json = path.startsWith('/v2/') && method === 'POST';
  const query = method === 'GET' ? encodeForm(params) : '';
  const response = await fetch(`${env.stripeUrl}${path}${query && `?${query}`}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.stripeKey}`,
      'Stripe-Version': VERSION,
      ...(account ? { 'Stripe-Account': account } : {}),
      ...(method === 'POST' ? { 'Content-Type': json ? 'application/json' : 'application/x-www-form-urlencoded' } : {}),
    },
    body: method !== 'POST' ? undefined : json ? JSON.stringify(params) : encodeForm(params),
  });
  const body = await response.json();
  if (!response.ok) throw new StripeError(response.status, body.error?.code ?? '', body.error?.message ?? '');
  return body;
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sign(secret: string, timestamp: string, body: string) {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, text.encode(`${timestamp}.${body}`)));
}

/** Comprueba que un aviso viene de Stripe y es de hace menos de cinco minutos. */
export async function isSigned(secret: string, header: string, body: string, now = Date.now()) {
  if (!secret) return false;
  const parts = header.split(',').map((part) => part.split('=', 2));
  const timestamp = parts.find(([key]) => key === 't')?.[1] ?? '';
  if (!(Math.abs(now / 1000 - Number(timestamp)) < 300)) return false;
  const expected = await sign(secret, timestamp, body);
  return parts.some(([key, value]) => key === 'v1' && sameText(value, expected));
}

/** Tarda lo mismo acierte o no, para no dar pistas. */
function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}
