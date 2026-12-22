import type { Env } from './env.ts';

/** Un error que la app sabe explicar (`src/lib/errors.ts`). */
export class AppError extends Error {}

async function call(url: string, headers: Record<string, string>, args: object) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  if (response.ok) return text ? JSON.parse(text) : null;
  const { message, code } = JSON.parse(text || '{}');
  // P0001 es un `raise exception` nuestro; PGRST3xx, una sesión que no vale.
  if (code === 'P0001') throw new AppError(message);
  if (response.status === 401 || code === '42501') throw new AppError('not_allowed');
  throw new Error(`Base de datos: ${response.status} ${code} ${message}`);
}

/** Llama a una función SQL con la clave secreta. */
export const asServer = <T = null>(env: Env, name: string, args: object): Promise<T> =>
  call(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
    apikey: env.secretKey,
    // Las claves nuevas (`sb_secret_`) no son un token.
    ...(env.secretKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${env.secretKey}` }),
  }, args);

/** Llama a una función SQL como la persona que ha hecho la petición: ella decide si puede. */
export const asUser = <T>(env: Env, request: Request, name: string, args: object = {}): Promise<T> =>
  call(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
    apikey: request.headers.get('apikey') ?? '',
    Authorization: request.headers.get('Authorization') ?? '',
  }, args);
