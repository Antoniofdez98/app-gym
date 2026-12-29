import { plural } from './format.ts';

/** Lo que devuelve `platform_status`. Solo cifras: ningún dato de los socios. */
export type PlatformStatus = {
  /** La última vez que el servidor pidió la web. Null: aún no se vigila. */
  web: { at: string; ok: boolean; detail: string | null } | null;
  days: DayChecks[];
  errors: { id: string; message: string; screen: string; platform: 'web' | 'android' | 'ios'; version: string; times: number; first_at: string; last_at: string }[];
  jobs: { name: string; failed: number; last_at: string; failing: boolean; message: string | null }[];
  push: { devices: number; waiting: number; retrying: number };
  accounts: { total: number; week: number; unconfirmed: number };
  /** Centros que cobran en la app, cuotas vivas y pagos en curso. `late` y `stale`: lo que se ha quedado a medias. */
  payments: { gyms: number; subscriptions: number; processing: number; late: number; stale: number };
  /** Los correos que avisan de un fallo: si están activados, cuándo salió el último, los que esperan y los que llevan media hora esperando. */
  alerts: { on: boolean; last_at: string | null; waiting: number; stuck: number };
  /** La última copia de seguridad. Null: todavía ninguna. */
  backup: { at: string; bytes: number } | null;
  database: { bytes: number; migration: string };
};
/** Las comprobaciones que tocaban ese día, las que se hicieron y las que fueron bien. */
export type DayChecks = { day: string; expected: number; done: number; ok: number };

export type RoadmapStatus = 'waiting' | 'doing' | 'todo' | 'idea' | 'done' | 'discarded';
export type RoadmapItem = { title: string; phase: string; status: RoadmapStatus; detail: string; position: number; updated_at: string };

/** Por orden de lo que más importa mirar. */
export const roadmapLabels: Record<RoadmapStatus, string> = {
  waiting: 'Depende de ti', doing: 'En curso', todo: 'Pendiente', idea: 'Propuesta', done: 'Hecho', discarded: 'Descartado',
};

export type Problem = { tone: 'danger' | 'warning'; text: string };

/** Lo que cabe en el plan gratuito de Supabase. */
export const DATABASE_LIMIT = 500 * 1024 * 1024;

const JOBS: Record<string, string> = {
  push: 'mandar los avisos al móvil',
  'generate-sessions': 'crear las clases del horario',
  'notify-absences': 'avisar de quién deja de venir',
  'check-web': 'comprobar la web',
  'watch-health': 'avisar por correo si algo falla',
};
export const jobName = (name: string) => JOBS[name] ?? (name.startsWith('clean-') ? 'borrar datos antiguos' : name);

const minutesSince = (time: string, now: Date) => (now.getTime() - Date.parse(time)) / 60_000;

/** «hace 5 min», «hace 3 h», «hace 2 días» */
export function ago(time: string, now = new Date()): string {
  const minutes = Math.max(0, Math.floor(minutesSince(time, now)));
  if (minutes < 1) return 'ahora mismo';
  if (minutes < 60) return `hace ${minutes} min`;
  if (minutes < 1440) return `hace ${Math.floor(minutes / 60)} h`;
  return `hace ${plural(Math.floor(minutes / 1440), 'día', 'días')}`;
}

export const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

/** Qué parte del tiempo funcionó todo, de 0 a 1. Lo que no se comprobó cuenta como parado. */
export function uptime(days: DayChecks[]): number | null {
  const expected = days.reduce((sum, d) => sum + d.expected, 0);
  // Una comprobación puede caer a uno u otro lado de la medianoche.
  return expected ? Math.min(1, days.reduce((sum, d) => sum + Math.min(d.ok, d.expected), 0) / expected) : null;
}

/** «99,9 %», sin redondear hasta el 100 % si hubo algún corte. */
export function percent(part: number): string {
  if (part === 1) return '100 %';
  return `${(Math.floor(part * 1000) / 10).toFixed(1).replace('.', ',')} %`;
}

/** Lo que hay que mirar, empezando por lo más grave. Lo que va en rojo también lo mira `platform_ok`, que avisa sin abrir el panel. */
export function problems(status: PlatformStatus, now = new Date()): Problem[] {
  const found: Problem[] = [];
  const { web, jobs, push, errors, payments, alerts, backup, database } = status;
  if (web && minutesSince(web.at, now) > 25) {
    found.push({ tone: 'danger', text: `El servidor no comprueba la web desde ${ago(web.at, now)}. Puede que sus tareas estén paradas.` });
  } else if (web && !web.ok) {
    found.push({ tone: 'danger', text: `La web no responde (${web.detail ?? 'sin detalles'}).` });
  }
  for (const job of jobs.filter((j) => j.failing)) {
    found.push({ tone: 'danger', text: `Falla una tarea del servidor: ${jobName(job.name)}.` });
  }
  // Stripe renueva cada cuota el día que toca y confirma una domiciliación en menos de dos semanas.
  if (payments.late || payments.stale) {
    const stuck = [
      payments.late && `${plural(payments.late, 'cuota lleva', 'cuotas llevan')} más de un día sin renovarse`,
      payments.stale && `${plural(payments.stale, 'pago lleva', 'pagos llevan')} más de 15 días en curso`,
    ].filter(Boolean).join(' y ');
    found.push({ tone: 'danger', text: `${stuck}. Puede que no haya llegado un aviso de Stripe: míralo allí, en Webhooks.` });
  }
  // Salen en segundos: si uno espera media hora, es que no puede salir.
  if (alerts.stuck) {
    found.push({ tone: 'danger', text: `${plural(alerts.stuck, 'correo de aviso lleva', 'correos de aviso llevan')} más de media hora sin salir. Puede que se haya acabado el cupo de correos de hoy: míralo en Resend.` });
  }
  // Se hace una al día, y GitHub a veces la empieza con horas de retraso.
  if (backup && minutesSince(backup.at, now) > 36 * 60) {
    found.push({ tone: 'danger', text: `La última copia de seguridad es de ${ago(backup.at, now)}. Mira la tarea en GitHub.` });
  } else if (!backup) {
    found.push({ tone: 'warning', text: 'El servidor aún no tiene ninguna copia de seguridad.' });
  }
  if (push.retrying) {
    found.push({ tone: 'warning', text: `${plural(push.retrying, 'aviso al móvil no ha salido', 'avisos al móvil no han salido')} a la primera. Se vuelve a intentar.` });
  }
  const recent = errors.filter((e) => minutesSince(e.last_at, now) < 1440).length;
  if (recent) found.push({ tone: 'warning', text: `La app ha tenido ${plural(recent, 'fallo distinto', 'fallos distintos')} en las últimas 24 horas.` });
  if (database.bytes > DATABASE_LIMIT * 0.8) {
    found.push({ tone: 'warning', text: `La base de datos ocupa ${megabytes(database.bytes)} de los ${megabytes(DATABASE_LIMIT)} del plan gratuito.` });
  }
  return found;
}
