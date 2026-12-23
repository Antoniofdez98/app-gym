import { formatScore, type Day, type ScoreType } from './format.ts';

/** Ejercicios y entrenamientos de los que se guarda marca. El `id` va a la base de datos: no se cambia. */

export type RecordGroup = 'weights' | 'gymnastics' | 'girls' | 'heroes' | 'hyrox' | 'distance';
export type RecordExercise = {
  id: string; name: string; group: RecordGroup; type: Exclude<ScoreType, 'none'>;
  /** En qué consiste, si el nombre no lo dice. */
  detail?: string;
};

export const groupLabel: Record<RecordGroup, string> = {
  weights: 'Fuerza', gymnastics: 'Gimnásticos', girls: 'Girls', heroes: 'Heroes', hyrox: 'Hyrox', distance: 'Distancias',
};

const list = (group: RecordGroup, type: RecordExercise['type'], rows: [id: string, name: string, detail?: string][]): RecordExercise[] =>
  rows.map(([id, name, detail]) => ({ id, name, group, type, detail }));

export const recordExercises: RecordExercise[] = [
  ...list('weights', 'weight', [
    ['back-squat', 'Sentadilla trasera', 'Back squat'],
    ['front-squat', 'Sentadilla frontal', 'Front squat'],
    ['overhead-squat', 'Sentadilla sobre la cabeza', 'Overhead squat'],
    ['deadlift', 'Peso muerto', 'Deadlift'],
    ['sumo-deadlift', 'Peso muerto sumo', 'Sumo deadlift'],
    ['romanian-deadlift', 'Peso muerto rumano', 'Romanian deadlift'],
    ['bench-press', 'Press de banca', 'Bench press'],
    ['strict-press', 'Press militar', 'Strict press'],
    ['push-press', 'Push press'],
    ['push-jerk', 'Push jerk'],
    ['split-jerk', 'Split jerk'],
    ['clean-and-jerk', 'Dos tiempos', 'Clean & jerk'],
    ['clean', 'Cargada', 'Squat clean'],
    ['power-clean', 'Cargada de potencia', 'Power clean'],
    ['hang-power-clean', 'Cargada de potencia colgante', 'Hang power clean'],
    ['snatch', 'Arrancada', 'Squat snatch'],
    ['power-snatch', 'Arrancada de potencia', 'Power snatch'],
    ['hang-power-snatch', 'Arrancada de potencia colgante', 'Hang power snatch'],
    ['thruster', 'Thruster'],
    ['cluster', 'Cluster'],
    ['hip-thrust', 'Hip thrust'],
    ['barbell-row', 'Remo con barra', 'Barbell row'],
    ['weighted-pull-up', 'Dominada lastrada', 'Solo el peso que añades'],
    ['weighted-dip', 'Fondo lastrado', 'Solo el peso que añades'],
    ['turkish-get-up', 'Levantamiento turco', 'Turkish get-up'],
  ]),
  ...list('gymnastics', 'reps', [
    ['strict-pull-ups', 'Dominadas estrictas', 'Seguidas, sin soltarse'],
    ['kipping-pull-ups', 'Dominadas con kipping', 'Seguidas, sin soltarse'],
    ['chest-to-bar', 'Pecho a barra', 'Seguidas, sin soltarse'],
    ['toes-to-bar', 'Pies a barra', 'Seguidos, sin soltarse'],
    ['push-ups', 'Flexiones', 'Seguidas'],
    ['handstand-push-ups', 'Flexiones en pino', 'Seguidas'],
    ['bar-muscle-ups', 'Muscle-ups en barra', 'Seguidos'],
    ['ring-muscle-ups', 'Muscle-ups en anillas', 'Seguidos'],
    ['double-unders', 'Saltos dobles', 'Seguidos, sin fallar'],
  ]),
  ...list('girls', 'time', [
    ['angie', 'Angie', '100 dominadas, 100 flexiones, 100 abdominales y 100 sentadillas'],
    ['annie', 'Annie', '50-40-30-20-10 saltos dobles y abdominales'],
    ['diane', 'Diane', '21-15-9 peso muerto (102/70 kg) y flexiones en pino'],
    ['elizabeth', 'Elizabeth', '21-15-9 cargadas (61/43 kg) y fondos en anillas'],
    ['fran', 'Fran', '21-15-9 thrusters (43/30 kg) y dominadas'],
    ['grace', 'Grace', '30 dos tiempos (61/43 kg)'],
    ['helen', 'Helen', '3 rondas: 400 m, 21 swings (24/16 kg) y 12 dominadas'],
    ['isabel', 'Isabel', '30 arrancadas (61/43 kg)'],
    ['jackie', 'Jackie', '1000 m de remo, 50 thrusters (20/15 kg) y 30 dominadas'],
    ['karen', 'Karen', '150 lanzamientos de balón (9/6 kg)'],
    ['kelly', 'Kelly', '5 rondas: 400 m, 30 saltos al cajón y 30 lanzamientos de balón'],
    ['nancy', 'Nancy', '5 rondas: 400 m y 15 sentadillas sobre la cabeza (43/30 kg)'],
  ]),
  ...list('girls', 'rounds_reps', [
    ['cindy', 'Cindy', 'AMRAP 20 min: 5 dominadas, 10 flexiones y 15 sentadillas'],
    ['mary', 'Mary', 'AMRAP 20 min: 5 flexiones en pino, 10 pistols y 15 dominadas'],
  ]),
  ...list('heroes', 'time', [
    ['dt', 'DT', '5 rondas (70/47 kg): 12 pesos muertos, 9 cargadas colgantes y 6 push jerks'],
    ['jt', 'JT', '21-15-9 flexiones en pino, fondos en anillas y flexiones'],
    ['michael', 'Michael', '3 rondas: 800 m, 50 extensiones de espalda y 50 abdominales'],
    ['murph', 'Murph', 'Milla, 100 dominadas, 200 flexiones, 300 sentadillas y milla'],
    ['randy', 'Randy', '75 arrancadas de potencia (34/25 kg)'],
  ]),
  ...list('heroes', 'rounds_reps', [
    ['nate', 'Nate', 'AMRAP 20 min: 2 muscle-ups, 4 flexiones en pino y 8 swings (32/24 kg)'],
  ]),
  ...list('hyrox', 'time', [
    ['hyrox', 'Hyrox individual', 'La carrera entera'],
    ['hyrox-doubles', 'Hyrox dobles', 'La carrera entera, en pareja'],
    ['hyrox-ski', 'SkiErg 1000 m'],
    ['hyrox-row', 'Remo 1000 m'],
    ['hyrox-wall-balls', '100 lanzamientos de balón'],
  ]),
  ...list('distance', 'time', [
    ['run-400', 'Correr 400 m'],
    ['run-1k', 'Correr 1 km'],
    ['run-mile', 'Correr una milla'],
    ['run-5k', 'Correr 5 km'],
    ['run-10k', 'Correr 10 km'],
    ['run-half', 'Media maratón'],
    ['run-marathon', 'Maratón'],
    ['row-500', 'Remo 500 m'],
    ['row-2k', 'Remo 2 km'],
    ['row-5k', 'Remo 5 km'],
  ]),
];

const byId = new Map(recordExercises.map((e) => [e.id, e]));
export const recordExercise = (id: string) => byId.get(id);

/** Solo en los entrenamientos con pesos o versiones fijadas tiene sentido hablar de RX. */
export const hasRx = (e: RecordExercise) => e.group === 'girls' || e.group === 'heroes';

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function searchExercises(text: string, group: RecordGroup | null): RecordExercise[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return recordExercises.filter((e) =>
    (!group || e.group === group) && words.every((w) => plain(`${e.name} ${e.detail ?? ''}`).includes(w)));
}

export type PersonalRecord = {
  id: string; exercise: string; score_type: ScoreType; score: number; extra_reps: number; reps: number | null; rx: boolean; day: Day;
};

/** Negativo si `a` es mejor que `b`. */
export function compareRecords(a: PersonalRecord, b: PersonalRecord): number {
  if (a.rx !== b.rx) return a.rx ? -1 : 1; // lo escalado no se compara con RX
  return a.score_type === 'time' ? a.score - b.score : b.score - a.score || b.extra_reps - a.extra_reps;
}

/** La mejor marca; a igualdad, la primera que se hizo. */
export const bestRecord = <T extends PersonalRecord>(rows: T[]): T | undefined =>
  [...rows].sort((a, b) => compareRecords(a, b) || a.day.localeCompare(b.day))[0];

/** El mejor de cada número de repeticiones, de menos a más. Solo en pesos. */
export function bestByReps<T extends PersonalRecord>(rows: T[]): T[] {
  return [...new Set(rows.map((r) => r.reps!))].sort((a, b) => a - b).map((reps) => bestRecord(rows.filter((r) => r.reps === reps))!);
}

/** El 1RM: el que se ha hecho o, si es mayor, el que se estima con series de hasta 10 (fórmula de Epley). */
export function oneRepMax(rows: PersonalRecord[]): { kg: number; estimated: boolean } | null {
  const real = Math.max(0, ...rows.filter((r) => r.reps === 1).map((r) => r.score));
  const guess = Math.max(0, ...rows.filter((r) => r.reps! > 1 && r.reps! <= 10).map((r) => r.score * (1 + r.reps! / 30)));
  if (!real && !guess) return null;
  return guess > real ? { kg: Math.round(guess * 2) / 2, estimated: true } : { kg: real, estimated: false };
}

/** El peso de un porcentaje, redondeado a 0,5 kg: menos no se puede cargar en una barra. */
export const percentOf = (kg: number, percent: number) => Math.round((kg * percent) / 50) / 2;

export function recordText(r: PersonalRecord): string {
  const score = formatScore(r.score_type, r.score, r.extra_reps);
  if (r.reps) return r.reps === 1 ? score : `${score} × ${r.reps}`;
  return r.score_type === 'time' && r.score >= 3600 ? longTime(r.score) : score;
}

const longTime = (seconds: number) =>
  `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

/** `8:45` o `1:12:30`, en segundos. */
export function parseLongTime(text: string): number | null {
  const match = text.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/);
  if (!match || (match[1] && Number(match[2]) > 59)) return null;
  return Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) || null;
}
