/** El cronómetro del box. Todo sale del tiempo transcurrido, así que no se desfasa si la app se para. */

export type TimerMode = 'amrap' | 'forTime' | 'emom' | 'tabata';
export type TimerConfig =
  | { mode: 'amrap'; seconds: number }
  /** Sin `cap`, corre hasta que se para. */
  | { mode: 'forTime'; cap: number | null }
  | { mode: 'emom'; every: number; rounds: number }
  | { mode: 'tabata'; work: number; rest: number; rounds: number };

export const modeLabel: Record<TimerMode, string> = { amrap: 'AMRAP', forTime: 'Por tiempo', emom: 'EMOM', tabata: 'Tabata' };

/** Lo que da tiempo a dejar el móvil y coger la barra. */
export const READY = 10;

type Segment = { rest: boolean; round: number; start: number; end: number };

/** Los tramos, en segundos desde que se pulsa «Empezar». */
function segments(config: TimerConfig): Segment[] {
  switch (config.mode) {
    case 'amrap': return [{ rest: false, round: 1, start: READY, end: READY + config.seconds }];
    case 'forTime': return [{ rest: false, round: 1, start: READY, end: READY + (config.cap ?? Infinity) }];
    case 'emom':
      return Array.from({ length: config.rounds }, (_, i) => (
        { rest: false, round: i + 1, start: READY + i * config.every, end: READY + (i + 1) * config.every }));
    case 'tabata': {
      const { work, rest, rounds } = config;
      return Array.from({ length: rounds }, (_, i) => {
        const start = READY + i * (work + rest);
        const on = { rest: false, round: i + 1, start, end: start + work };
        // Después de la última no hace falta contar el descanso.
        return i === rounds - 1 || !rest ? [on] : [on, { rest: true, round: i + 1, start: start + work, end: start + work + rest }];
      }).flat();
    }
  }
}

export type TimerState = {
  phase: 'ready' | 'work' | 'rest' | 'done';
  /** Los segundos que se enseñan: los que quedan, o los que lleva si es por tiempo. */
  clock: number;
  round: number;
  rounds: number;
};

export function timerAt(config: TimerConfig, seconds: number): TimerState {
  const all = segments(config);
  const rounds = all.at(-1)!.round;
  if (seconds < READY) return { phase: 'ready', clock: Math.ceil(READY - seconds), round: 1, rounds };
  const now = all.find((s) => seconds < s.end);
  if (!now) return { phase: 'done', clock: config.mode === 'forTime' ? config.cap! : 0, round: rounds, rounds };
  return {
    phase: now.rest ? 'rest' : 'work',
    clock: config.mode === 'forTime' ? Math.floor(seconds - now.start) : Math.ceil(now.end - seconds),
    round: now.round, rounds,
  };
}

export type Cue = 'tick' | 'go' | 'rest' | 'end';

/** El sonido que toca entre dos instantes, o nada. Si han pasado varios, el último. */
export function cueBetween(config: TimerConfig, from: number, to: number): Cue | null {
  const cues: [number, Cue][] = [];
  const all = segments(config);
  all.forEach((s, i) => {
    cues.push([s.start, s.rest ? 'rest' : 'go']);
    if (i === all.length - 1) cues.push([s.end, 'end']);
  });
  const changes = cues.map(([at]) => at);
  for (const at of changes) for (const n of [3, 2, 1]) if (!changes.includes(at - n)) cues.push([at - n, 'tick']);
  return cues.filter(([at]) => at > from && at <= to).sort((a, b) => a[0] - b[0]).at(-1)?.[1] ?? null;
}

/** «7:05»; con horas, «1:07:05». */
export function clockText(seconds: number): string {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/**
 * El tamaño de letra con el que los números llenan el hueco, o null si aún no se ha medido:
 * en Android, un texto de tamaño 0 cierra la app.
 */
export function digitsSize(digits: string, width: number, max: number): number | null {
  const size = Math.min(width / (digits.length * 0.6), max);
  return size > 0 ? size : null;
}

export const DEFAULTS: { [M in TimerMode]: Extract<TimerConfig, { mode: M }> } = {
  amrap: { mode: 'amrap', seconds: 12 * 60 },
  forTime: { mode: 'forTime', cap: null },
  emom: { mode: 'emom', every: 60, rounds: 10 },
  tabata: { mode: 'tabata', work: 20, rest: 10, rounds: 8 },
};

/** El cronómetro que pide un WOD según su texto. Es una propuesta: se puede cambiar antes de empezar. */
export function suggestTimer(text: string): TimerConfig {
  // En un planning hay varios bloques con minutos: cuenta el del WOD.
  const wod = text.split(/\n{2,}/).find((part) => /^WOD\b.*\(\d+ min\)/.test(part)) ?? text;
  const number = (...patterns: RegExp[]) => {
    for (const pattern of patterns) {
      const n = Number(wod.match(pattern)?.[1]);
      if (n > 0 && n <= 180) return n;
    }
    return null;
  };
  const amrap = number(/AMRAP[^\d\n]{0,12}(\d+)/i, /(\d+)\s*(?:min\w*|['’′])\s*(?:de\s+)?AMRAP/i);
  if (amrap) return { mode: 'amrap', seconds: amrap * 60 };
  const emom = number(/EMOM[^\d\n]{0,12}(\d+)/i, /(\d+)\s*(?:min\w*|['’′])\s*(?:de\s+)?EMOM/i);
  if (emom) return { mode: 'emom', every: 60, rounds: emom };
  const intervals = wod.match(/(\d+) s de trabajo y (\d+) s de descanso/);
  if (intervals) {
    const [work, rest] = [Number(intervals[1]), Number(intervals[2])];
    const minutes = number(/\((\d+) min\)/) ?? 4;
    return { mode: 'tabata', work, rest, rounds: Math.max(1, Math.round((minutes * 60) / (work + rest))) };
  }
  if (/tabata/i.test(wod)) return DEFAULTS.tabata;
  const cap = number(/(?:l[ií]mite|time ?cap|tope|cap)\D{0,5}(\d+)/i);
  return { mode: 'forTime', cap: cap && cap * 60 };
}

export type TimerField = { key: string; label: string; min: number; max: number; optional?: boolean };

/** Lo que se puede cambiar de cada modo antes de empezar. */
export const timerFields: Record<TimerMode, TimerField[]> = {
  amrap: [{ key: 'minutes', label: 'Minutos', min: 1, max: 180 }],
  forTime: [{ key: 'cap', label: 'Límite en minutos (opcional)', min: 1, max: 180, optional: true }],
  emom: [{ key: 'every', label: 'Segundos por ronda', min: 5, max: 1800 }, { key: 'rounds', label: 'Rondas', min: 1, max: 100 }],
  tabata: [
    { key: 'work', label: 'Trabajo (s)', min: 5, max: 1800 }, { key: 'rest', label: 'Descanso (s)', min: 0, max: 1800 },
    { key: 'rounds', label: 'Rondas', min: 1, max: 100 },
  ],
};

export type TimerValues = Record<string, string>;

export function timerValues(config: TimerConfig): TimerValues {
  switch (config.mode) {
    case 'amrap': return { minutes: String(config.seconds / 60) };
    case 'forTime': return { cap: config.cap ? String(config.cap / 60) : '' };
    case 'emom': return { every: String(config.every), rounds: String(config.rounds) };
    case 'tabata': return { work: String(config.work), rest: String(config.rest), rounds: String(config.rounds) };
  }
}

/** Lo escrito, o null si algo falta o no vale. */
export function readTimer(mode: TimerMode, values: TimerValues): TimerConfig | null {
  const read: Record<string, number | null> = {};
  for (const { key, min, max, optional } of timerFields[mode]) {
    const text = (values[key] ?? '').trim();
    if (!text && optional) {
      read[key] = null;
      continue;
    }
    const n = /^\d+$/.test(text) ? Number(text) : -1;
    if (n < min || n > max) return null;
    read[key] = n;
  }
  switch (mode) {
    case 'amrap': return { mode, seconds: read.minutes! * 60 };
    case 'forTime': return { mode, cap: read.cap && read.cap * 60 };
    case 'emom': return { mode, every: read.every!, rounds: read.rounds! };
    case 'tabata': return { mode, work: read.work!, rest: read.rest!, rounds: read.rounds! };
  }
}
