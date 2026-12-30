/**
 * Manda por correo los avisos de que algo falla. La llama el propio servidor cada 10 minutos
 * (`private.send_alerts`), pero no se fía de quien llama: qué se manda y a quién lo decide `take_alerts`,
 * y contesta siempre lo mismo. Quien la llame desde fuera solo adelanta lo que ya iba a salir.
 */
import { AppError, asServer } from '../_shared/db.ts';
import type { Env } from '../_shared/env.ts';

const FROM = 'Barzen <no-reply@barzen.app>';

export type AlertEnv = Env & { resendKey: string; resendUrl: string };
export type Alert = {
  id: number; kind: 'down' | 'up' | 'test'; problems: string[]; still: string[]; last: boolean; tries: number; created_at: string;
};

export async function handle(request: Request, env: AlertEnv): Promise<Response> {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  try {
    // Sin esto no se recoge nada: lo pendiente espera, y el panel acaba diciendo que está atascado.
    if (!env.resendKey || !env.webUrl) throw new AppError('email_unavailable');
    const { to, alerts } = await asServer<{ to: string[]; alerts: Alert[] }>(env, 'take_alerts', {});
    for (const [index, alert] of alerts.entries()) {
      // Resend admite pocas peticiones por segundo.
      if (index) await new Promise((resolve) => setTimeout(resolve, 600));
      const sent = await deliver(env, to, alert);
      if (sent !== null) await asServer(env, 'alert_result', { p_id: alert.id, p_sent: sent });
    }
  } catch (error) {
    console.error(error instanceof AppError ? `Avisos: ${error.message}` : error);
  }
  return new Response(null, { status: 204 });
}

/** Si salió. Null: no se sabe, y se repite igual en la próxima vuelta. */
async function deliver(env: AlertEnv, to: string[], alert: Alert): Promise<boolean | null> {
  let response: Response;
  try {
    response = await fetch(`${env.resendUrl}/emails`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendKey}`,
        'Content-Type': 'application/json',
        // Si el correo salió y no dio tiempo a apuntarlo, al repetirlo Resend no lo manda dos veces.
        // Tras un rechazo la clave cambia, por si Resend lo recordara.
        'Idempotency-Key': ['barzen-alert', new URL(env.supabaseUrl).host, alert.id, alert.created_at, alert.tries].join('/'),
      },
      body: JSON.stringify({ from: FROM, to, ...compose(alert, `${env.webUrl}/panel`) }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return null;
  }
  if (response.ok) return true;
  // Sin el texto: puede llevar el correo de la persona.
  const { name } = (await response.json().catch(() => ({}))) as { name?: string };
  // Con esa clave ya se mandó, a otras direcciones o con otro texto; o se está mandando ahora mismo.
  if (response.status === 409) return name === 'invalid_idempotent_request' ? true : null;
  console.error(`Resend: ${response.status} ${name}`);
  return false;
}

/** Cada fallo de `private.health_problems`: cómo se dice cuando aparece y cuando se arregla, y qué es. */
const PROBLEMS: Record<string, { down: string; up: string; detail: string }> = {
  web: {
    down: 'La web no responde',
    up: 'La web vuelve a responder',
    detail: 'El servidor la ha pedido dos veces seguidas y ninguna ha contestado bien. Si el enlace de abajo tampoco abre, el panel está también en la app del móvil.',
  },
  checks: {
    down: 'El servidor ha dejado de comprobar la web',
    up: 'El servidor vuelve a comprobar la web',
    detail: 'Lleva más de 25 minutos sin hacerlo: puede que sus tareas programadas estén paradas.',
  },
  jobs: {
    down: 'Falla una tarea del servidor',
    up: 'Las tareas del servidor vuelven a funcionar',
    detail: 'La última vez que se hizo, dio un error. El panel dice qué tarea es y cuál fue el error.',
  },
  payments: {
    down: 'Hay cobros a medias',
    up: 'Los cobros vuelven a estar al día',
    detail: 'Una cuota lleva más de un día sin renovarse o un pago lleva más de 15 días en curso. Puede que no haya llegado un aviso de Stripe: míralo allí, en Webhooks.',
  },
  backup: {
    down: 'La copia de seguridad no se hace',
    up: 'La copia de seguridad vuelve a hacerse',
    detail: 'La última tiene más de un día y medio. Mira la tarea en GitHub.',
  },
};
/** Un fallo que esta función aún no conoce. */
const OTHER = { down: 'Algo falla en el servidor', up: 'Lo que fallaba en el servidor se ha arreglado', detail: 'El panel dice qué es.' };
const say = (problem: string) => (Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : OTHER);
const lower = (text: string) => text[0].toLowerCase() + text.slice(1);
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** El mismo aspecto que los correos de la cuenta (`supabase/templates/`). */
export function compose({ kind, problems, still, last }: Alert, link: string) {
  let title: string;
  /** Los párrafos. `lead` va delante, en negrita. */
  let lines: { lead?: string; text: string }[];
  let note: string;
  if (kind === 'test') {
    title = 'Los avisos por correo funcionan';
    lines = [{ text: 'Es una prueba pedida desde el panel. Cuando el servidor vea que algo falla escribirá a esta dirección, y otra vez cuando deje de fallar.' }];
    note = 'El servidor lo comprueba todo cada 10 minutos.';
  } else if (kind === 'up') {
    title = !still.length ? 'Ya funciona todo' : problems.length === 1 ? say(problems[0]).up : 'Se han arreglado varias cosas';
    lines = problems.length === 1 && still.length ? [] : problems.map((p) => ({ text: `${say(p).up}.` }));
    note = 'El servidor ha hecho dos comprobaciones seguidas sin ver el fallo.';
  } else {
    title = problems.length === 1 ? say(problems[0]).down : 'Fallan varias cosas';
    lines = problems.map((p) => (problems.length === 1 ? { text: say(p).detail } : { lead: `${say(p).down}.`, text: say(p).detail }));
    note = 'Llegará otro correo cuando se arregle.';
  }
  if (still.length) lines.push({ text: `Sigue sin arreglarse: ${still.map((p) => lower(say(p).down)).join(', ')}.` });
  if (last) note += ' Es el octavo aviso en 24 horas. Para no llenar el buzón, los siguientes esperarán unas horas: mientras tanto, el panel sigue al día.';
  return {
    subject: `Barzen: ${lower(title)}`,
    text: [title, ...lines.map(({ lead, text }) => (lead ? `${lead} ${text}` : text)), `Abrir el panel: ${link}`, note].join('\n\n'),
    html: `<!doctype html>
<html lang="es">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
  <body style="font-family: sans-serif; font-size: 16px; line-height: 1.5; color: #14181f">
    <h2>${escape(title)}</h2>
${lines.map(({ lead, text }) => `    <p>${lead ? `<strong>${escape(lead)}</strong> ` : ''}${escape(text)}</p>`).join('\n')}
    <p>
      <a href="${escape(link)}" style="display: inline-block; padding: 12px 20px; border-radius: 24px; background: #16233f; color: #ffffff; text-decoration: none">Abrir el panel</a>
    </p>
    <p style="color: #5b6472">${escape(note)}</p>
  </body>
</html>`,
  };
}
