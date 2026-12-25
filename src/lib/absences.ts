import { compactDate, plural, type Day } from './format.ts';

/** Un socio que deja de venir, o a quien ya se ha contactado. Lo decide `private.absences`. */
export type Absence = {
  profile_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  /** Null si ya no cumple ninguna condición: solo sigue aquí porque se le contactó. */
  kind: 'stopped' | 'less' | 'never' | null;
  last_visit: Day | null;
  days_away: number;
  usual_per_week: number | null;
  recent_per_week: number | null;
  plan_ends_on: Day;
  contacted_on: Day | null;
  snoozed_until: Day | null;
  photo: string | null;
};

export const isSnoozed = (a: Absence, now: Day) => !!a.snoozed_until && a.snoozed_until > now;
export const isBack = (a: Absence) => !!a.last_visit && !!a.contacted_on && a.last_visit > a.contacted_on;

const perWeek = (n: number) => (n < 1 ? 'menos de 1 día por semana' : `${plural(Math.round(n), 'día', 'días')} por semana`);

/** Por qué está en la lista, en una o dos frases. */
export function absenceReason(a: Absence, now: Day): string {
  const last = a.last_visit && `Su última clase fue el ${compactDate(a.last_visit, now)}.`;
  const plan = a.plan_ends_on < now ? `Su tarifa acabó el ${compactDate(a.plan_ends_on, now)}.` : null;
  const why = a.kind === 'never' ? 'Tiene tarifa y aún no ha venido.'
    : a.kind === 'less' ? `Ahora viene ${perWeek(a.recent_per_week!)}. Antes, ${perWeek(a.usual_per_week!)}.`
      : a.kind === 'stopped' && a.usual_per_week ? `${last} Venía ${perWeek(a.usual_per_week)}.` : last;
  return [why, plan].filter(Boolean).join(' ');
}

/** El mensaje que se propone. Quien lo manda lo puede cambiar antes de enviarlo. */
export function absenceMessage(a: Absence, sender: string, gym: string): string {
  const first = (name: string) => name.trim().split(/\s+/)[0];
  const text = {
    never: 'He visto que aún no has podido venir a ninguna clase. ¿Te ayudo a elegir un horario para empezar?',
    less: 'Últimamente te vemos menos por aquí. ¿Va todo bien? Si te viene mejor otro horario, dime y lo buscamos.',
    stopped: 'Hace días que no te vemos por aquí. ¿Va todo bien? Si quieres volver, dime y buscamos un horario que te venga bien.',
  }[a.kind ?? 'stopped'];
  return `Hola, ${first(a.full_name)}. Soy ${first(sender)}, de ${gym}. ${text}`;
}

const SPAIN = ['Europe/Madrid', 'Atlantic/Canary', 'Africa/Ceuta'];

/** El teléfono con prefijo y sin signos, como lo pide WhatsApp. Null si no se puede saber el prefijo. */
export function whatsappNumber(phone: string | null, timezone: string): string | null {
  const clean = (phone ?? '').replace(/[^\d+]/g, '');
  const digits = clean.replace(/\D/g, '');
  if (/^(\+|00)/.test(clean)) {
    const number = clean.startsWith('+') ? digits : digits.slice(2);
    return /^[1-9]\d{7,14}$/.test(number) ? number : null;
  }
  // Sin prefijo solo se da por hecho en España, y solo con un móvil.
  return SPAIN.includes(timezone) && /^[67]\d{8}$/.test(digits) ? `34${digits}` : null;
}
