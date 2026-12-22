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

export function today(timeZone: string, now = new Date()): Day {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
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
    if (weekdays.includes(utc(day).getUTCDay() || 7)) days.push(day);
  }
  return days;
}

/** 1 = lunes … 7 = domingo */
export const weekdayName = (isoWeekday: number) => capitalize(WEEKDAYS[isoWeekday % 7]);
export const shortWeekday = (day: Day) => capitalize(WEEKDAYS[utc(day).getUTCDay()].slice(0, 3));
export const dayNumber = (day: Day) => String(utc(day).getUTCDate());

export function longDay(day: Day, now?: Day): string {
  if (now && day === now) return 'Hoy';
  if (now && day === addDays(now, 1)) return 'Mañana';
  if (now && day === addDays(now, -1)) return 'Ayer';
  const date = utc(day);
  return `${capitalize(WEEKDAYS[date.getUTCDay()])} ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`;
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

export function parseDuration(text: string): number | null {
  const match = text.trim().match(/^(\d{1,3}):([0-5]\d)$/);
  return (match && Number(match[1]) * 60 + Number(match[2])) || null; // 0:00 no es un tiempo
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

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
