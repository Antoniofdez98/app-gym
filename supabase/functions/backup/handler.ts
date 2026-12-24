/**
 * La copia de seguridad. No la pide una persona, sino la tarea diaria de un repositorio privado de
 * GitHub, que se identifica con el token que GitHub firma para cada ejecución: no hay contraseñas.
 */
import { asServer } from '../_shared/db.ts';
import type { Env } from '../_shared/env.ts';

const ISSUER = 'https://token.actions.githubusercontent.com';
export const AUDIENCE = 'barzen-backup';

type Key = JsonWebKey & { kid: string };
/** `repository` es el número del repositorio, que no cambia aunque otro use su nombre. */
export type BackupEnv = Env & { repository: string; keys?: () => Promise<Key[]> };

const githubKeys = async () => ((await (await fetch(`${ISSUER}/.well-known/jwks`)).json()) as { keys: Key[] }).keys;
const bytes = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part)));

async function isOurTask(env: BackupEnv, token: string): Promise<boolean> {
  const [head, body, signature, extra] = token.split('.');
  if (!env.repository || !signature || extra !== undefined) return false;
  try {
    const { alg, kid } = json(head);
    const jwk = alg === 'RS256' && (await (env.keys ?? githubKeys)()).find((k) => k.kid === kid);
    if (!jwk) return false;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, algorithm, false, ['verify']);
    if (!await crypto.subtle.verify(algorithm, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`))) return false;
    const claims = json(body);
    const now = Date.now() / 1000;
    return claims.iss === ISSUER && claims.aud === AUDIENCE && claims.exp > now && claims.nbf <= now + 60
      && claims.repository_id === env.repository && claims.ref === 'refs/heads/main'
      && ['schedule', 'workflow_dispatch', 'push'].includes(claims.event_name);
  } catch {
    return false;
  }
}

/** Sin cuerpo devuelve la copia, como un texto en JSON (`jq -r .` lo saca); con `{ "bytes": 123 }` apunta que ya está guardada. */
export async function handle(request: Request, env: BackupEnv): Promise<Response> {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!await isOurTask(env, (request.headers.get('Authorization') ?? '').replace('Bearer ', ''))) {
    return new Response('no autorizado', { status: 401 });
  }
  try {
    const body = await request.text();
    if (body) {
      await asServer(env, 'backup_done', { p_bytes: JSON.parse(body).bytes });
      return new Response('ok');
    }
    // Pasa de largo, sin guardarla en memoria.
    const dump = await fetch(`${env.supabaseUrl}/rest/v1/rpc/backup_dump`, {
      method: 'POST',
      headers: {
        apikey: env.secretKey,
        ...(env.secretKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${env.secretKey}` }),
      },
    });
    if (!dump.ok) throw new Error(`Base de datos: ${dump.status} ${await dump.text()}`);
    return new Response(dump.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error(error);
    return new Response('error', { status: 500 });
  }
}
