import type { Enums } from './database.types';

/** Los días viajan como `AAAA-MM-DD`, ya en la zona horaria del gimnasio. */
export type Day = string;
export type ScoreType = Enums<'score_type'>;

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const utc = (day: Day) => new Date(`${day}T00:00:00Z`);

// Crear uno de estos es de lo más lento que hace el móvil, y se pide el día en cada pantalla: uno por zona horaria.
const formats = new Map<string, Intl.DateTimeFormat>();
function format(timeZone: string, kind: 'day' | 'clock') {
  const key = `${kind} ${timeZone}`;
  let made = formats.get(key);
  if (!made) {
    made = kind === 'day'
      ? new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
      : new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formats.set(key, made);
  }
  return made;
}

export function today(timeZone: string, now = new Date()): Day {
  const parts = format(timeZone, 'day').formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Lo que falta para un día y una hora del gimnasio; negativo si ya ha pasado. */
export function minutesUntil(day: Day, time: string, timeZone: string, now = new Date()): number {
  const clock = format(timeZone, 'clock').format(now);
  const at = (d: Day, t: string) => Date.parse(`${d}T${t.slice(0, 5)}:00Z`);
  return (at(day, time) - at(today(timeZone, now), clock)) / 60_000;
}

export function addDays(day: Day, n: number): Day {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** Los próximos `count` días, contando el primero, que caen en esos días de la semana (1 = lunes). */
export function trainingDays(from: Day, weekdays: number[], count: number): Day[] {
  if (!weekdays.length) return [];
  const days: Day[] = [];
  for (let day = from; days.length < count; day = addDays(day, 1)) {
    if (weekdays.includes(isoWeekday(day))) days.push(day);
  }
  return days;
}

/** 1 = lunes … 7 = domingo */
export const weekdayName = (isoWeekday: number) => capitalize(WEEKDAYS[isoWeekday % 7]);
export const isoWeekday = (day: Day) => utc(day).getUTCDay() || 7;
/** El lunes de su semana. */
export const weekStart = (day: Day) => addDays(day, 1 - isoWeekday(day));
export const shortWeekday = (day: Day) => capitalize(WEEKDAYS[utc(day).getUTCDay()].slice(0, 3));
export const dayNumber = (day: Day) => String(utc(day).getUTCDate());

export function longDay(day: Day, now?: Day): string {
  if (now && day === now) return 'Hoy';
  if (now && day === addDays(now, 1)) return 'Mañana';
  if (now && day === addDays(now, -1)) return 'Ayer';
  const date = utc(day);
  return `${capitalize(WEEKDAYS[date.getUTCDay()])} ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`;
}

/** «16 ene», y con el año solo si puede confundirse con otro. */
export function compactDate(day: Day, now: Day): string {
  const date = utc(day);
  const text = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)}`;
  return day > addDays(now, -180) && day < addDays(now, 300) ? text : `${text} ${day.slice(0, 4)}`;
}

/** El último día de su mes. */
export const monthEnd = (day: Day) => addDays(moveMonth(`${day.slice(0, 7)}-01`, 1), -1);
/** «diciembre», para usarlo dentro de una frase. */
export const monthWord = (day: Day) => MONTHS[utc(day).getUTCMonth()];
/** «Enero 2027» */
export const monthName = (day: Day) => `${capitalize(MONTHS[utc(day).getUTCMonth()])} ${day.slice(0, 4)}`;

/** El día 1 del mes que está `n` meses después. */
export function moveMonth(day: Day, n: number): Day {
  const date = utc(`${day.slice(0, 7)}-01`);
  date.setUTCMonth(date.getUTCMonth() + n);
  return date.toISOString().slice(0, 10);
}

/** Los días del mes de `day`, con huecos delante para que la semana empiece en lunes. */
export function monthDays(day: Day): (Day | null)[] {
  const first = moveMonth(day, 0);
  const blanks = (utc(first).getUTCDay() || 7) - 1;
  const count = utc(addDays(moveMonth(day, 1), -1)).getUTCDate();
  return [...Array<null>(blanks).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
}

export const shortDate = (day: Day) => day.split('-').reverse().join('/');

/** `5/1/2027` o `05-01-2027` -> `2027-01-05`; null si no es una fecha real. */
export function parseDate(text: string): Day | null {
  const match = text.trim().match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (!match) return null;
  const day = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  const date = utc(day);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : null;
}

/** `7:30` -> `07:30`; null si no es una hora real. */
export function parseTime(text: string): string | null {
  const match = text.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

/** Las horas de inicio de una clase detrás de otra, desde la primera hasta la última incluida. */
export function startTimes(first: string, last: string, minutes: number): string[] {
  const [from, to] = [first, last].map((time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)));
  const times: string[] = [];
  for (let at = from; at <= to; at += minutes) {
    times.push(`${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`);
  }
  return times;
}

/** Número entero o decimal con coma o punto; null si no lo es o es negativo. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
}

export function parseInteger(text: string): number | null {
  return /^\d+$/.test(text.trim()) ? Number(text) : null;
}

export function money(cents: number): string {
  const euros = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');
  return `${euros} €`;
}

/**
 * Lo escrito al apuntar un resultado; null si falta algo o no vale. `second` son los segundos o las
 * reps sueltas, y vacío cuenta como cero.
 */
export function readScore(type: ScoreType, first: string, second: string): { score: number; extra_reps: number } | null {
  const orZero = (text: string) => (text.trim() ? parseInteger(text) : 0);
  if (type === 'time') {
    const [minutes, seconds] = [orZero(first), orZero(second)];
    if (minutes === null || seconds === null || seconds > 59) return null;
    const score = minutes * 60 + seconds;
    return score ? { score, extra_reps: 0 } : null; // 0:00 no es un tiempo
  }
  const score = type === 'weight' ? parseNumber(first) : parseInteger(first);
  const extra_reps = type === 'rounds_reps' ? orZero(second) : 0;
  return score === null || extra_reps === null ? null : { score, extra_reps };
}

export function formatScore(type: ScoreType, score: number, extraReps: number): string {
  switch (type) {
    case 'time':
      return `${Math.floor(score / 60)}:${String(Math.round(score % 60)).padStart(2, '0')}`;
    case 'rounds_reps':
      return extraReps ? `${score} + ${extraReps}` : `${score} rondas`;
    case 'weight':
      return `${String(score).replace('.', ',')} kg`;
    default:
      return `${score} reps`;
  }
}

export const scoreTypeLabel: Record<ScoreType, string> = {
  time: 'Por tiempo',
  rounds_reps: 'Rondas + reps',
  reps: 'Repeticiones',
  weight: 'Peso',
  none: 'Sin puntuación',
};

/** El plazo para cancelar, que se guarda en minutos. */
export function deadlineLabel(minutes: number): string {
  if (minutes === 0) return 'Hasta que empieza';
  if (minutes % 1440 === 0) return `${plural(minutes / 1440, 'día', 'días')} antes`;
  if (minutes % 60 === 0) return `${plural(minutes / 60, 'hora', 'horas')} antes`;
  return `${minutes} min antes`;
}

/** «las 17:00», «la 01:00» */
export const clockText = (time: string) => `${time.startsWith('01') ? 'la' : 'las'} ${time}`;

/** Cuándo se abren unas reservas: «el domingo 27 de diciembre a las 20:00», «mañana». A medianoche basta con el día. */
export function openingText(day: Day, time: string, now: Day): string {
  const near = day === now || day === addDays(now, 1);
  const text = longDay(day, now).toLowerCase();
  return `${near ? '' : 'el '}${text}${time === '00:00' ? '' : ` a ${clockText(time)}`}`;
}

/** Hasta qué hora se cancela sin gastar la clase: «las 17:00», «las 23:00 del día anterior». */
export function cancelLimit(startTime: string, deadline: number): string {
  const [hours, minutes] = startTime.split(':').map(Number);
  const at = hours * 60 + minutes - deadline;
  const days = -Math.floor(at / 1440);
  const inDay = at + days * 1440;
  const hour = Math.floor(inDay / 60);
  return clockText(`${String(hour).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`) + ['', ' del día anterior', ' de dos días antes'][days];
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Cuántas clases da una tarifa, en su detalle. */
export function planClasses(p: { kind: string; credits: number | null; weekly_limit: number | null; valid_days: number | null }): string {
  if (p.kind === 'pack') return `${plural(p.credits!, 'clase', 'clases')}, caduca a los ${p.valid_days} días`;
  if (p.credits) return `${plural(p.credits, 'clase', 'clases')} al mes`;
  return p.weekly_limit ? `${plural(p.weekly_limit, 'clase', 'clases')} por semana` : 'Clases ilimitadas';
}

export function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «a, b y c» (sin `Intl.ListFormat`, que no está en Android ni iOS). */
export const listText = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;

export const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim());

/** «hoy», «mañana» o «el lunes 28 de diciembre», para seguir una frase. */
export function whenText(day: Day, now: Day) {
  const text = longDay(day, now).toLowerCase();
  return text.includes(' ') ? `el ${text}` : text;
}
