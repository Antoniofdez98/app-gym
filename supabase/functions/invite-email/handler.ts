/**
 * Manda por correo una invitación recién creada: `{ token }`. A quién y si se puede lo decide
 * `invite_email`, que se llama con la sesión de quien la pide.
 */
import { AppError, asUser } from '../_shared/db.ts';
import type { Env } from '../_shared/env.ts';

const FROM = 'Barzen <no-reply@barzen.app>';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export type InviteEnv = Env & { resendKey: string; resendUrl: string };
export type Invite = { to: string; gym: string; admin: boolean };

export async function handle(request: Request, env: InviteEnv): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { token } = (await request.json()) as { token?: unknown };
    // Va dentro de un enlace: solo lo que genera la base de datos.
    if (typeof token !== 'string' || !/^[0-9a-f]{48}$/.test(token)) throw new AppError('invite_not_found');
    if (!env.resendKey || !env.webUrl) throw new AppError('email_unavailable');
    const invite = await asUser<Invite>(env, request, 'invite_email', { p_token: token });
    const response = await fetch(`${env.resendUrl}/emails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [invite.to], ...compose(invite, `${env.webUrl}/invite/${token}`) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // Sin el texto: puede llevar el correo de la persona.
      const { name } = (await response.json().catch(() => ({}))) as { name?: string };
      console.error(`Resend: ${response.status} ${name}`);
      throw new AppError(name === 'daily_quota_exceeded' || name === 'monthly_quota_exceeded' ? 'email_limit' : 'email_failed');
    }
    return reply(200, {});
  } catch (error) {
    if (error instanceof AppError) return reply(400, { message: error.message });
    console.error(error);
    return reply(500, { message: 'email_failed' });
  }
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** El mismo aspecto que los correos de la cuenta (`supabase/templates/`). */
export function compose({ to, gym, admin }: Invite, link: string) {
  // El nombre lo escribe el centro: en el asunto, en una sola línea.
  const name = gym.replace(/\s+/g, ' ').trim();
  const title = admin ? `Administra ${name} en Barzen` : `${name} te ha invitado`;
  const text = admin
    ? `Te han invitado a administrar ${name} en Barzen, la app para llevar las clases, las reservas y los socios.`
    : `Ya puedes reservar tus clases de ${name} en Barzen. Entrarás directamente, sin esperar a que te acepten.`;
  const how = 'Entra siempre desde este enlace: así no hace falta ningún código.';
  const note = `Es solo para ${to}, sirve una vez y caduca en 7 días. Si no esperabas este correo, no hagas nada.`;
  return {
    subject: title,
    text: `${text}\n\nAceptar la invitación: ${link}\n\n${how}\n\n${note}`,
    html: `<!doctype html>
<html lang="es">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
  <body style="font-family: sans-serif; font-size: 16px; line-height: 1.5; color: #14181f">
    <h2>${escape(title)}</h2>
    <p>${escape(text)}</p>
    <p>
      <a href="${escape(link)}" style="display: inline-block; padding: 12px 20px; border-radius: 24px; background: #16233f; color: #ffffff; text-decoration: none">Aceptar la invitación</a>
    </p>
    <p>${how}</p>
    <p style="color: #5b6472">${escape(note)}</p>
  </body>
</html>`,
  };
}
