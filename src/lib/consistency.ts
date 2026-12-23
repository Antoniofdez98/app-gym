import { plural } from './format.ts';

export type Consistency = { weeks: number; best_weeks: number; this_week: number; this_year: number; total: number };

const FIRST = [10, 25, 50];

/** La siguiente cifra redonda de clases: 10, 25, 50 y después de 100 en 100. */
export const nextMilestone = (total: number) => FIRST.find((n) => n > total) ?? (Math.floor(total / 100) + 1) * 100;

/** Una frase que anima, sin regañar a quien ha parado. */
export function consistencyText({ weeks, best_weeks: best, this_week: week }: Consistency): string {
  if (!weeks) return best > 1 ? `Tu mejor racha fue de ${best} semanas. Ven esta semana y empieza otra.` : 'Ven esta semana y empieza una racha.';
  if (!week) return `Ven esta semana y serán ${weeks + 1}.`;
  if (weeks >= best && weeks > 1) return 'Es tu mejor racha.';
  return best > weeks ? `Tu mejor racha es de ${plural(best, 'semana', 'semanas')}.` : 'Vuelve la semana que viene y serán 2.';
}
