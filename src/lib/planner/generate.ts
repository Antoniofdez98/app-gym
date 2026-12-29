import { exercises, SAVASANA, type BlockKind, type Exercise, type Gear, type Level, type Modality, type Muscle } from './exercises.ts';

/** Genera entrenamientos a partir del catálogo. Con la misma semilla sale siempre lo mismo. */

export type Focus =
  | 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'chest' | 'back' | 'shoulders' | 'arms'
  | 'quads' | 'posterior' | 'core' | 'cardio';
export type WodFormat = 'any' | 'amrap' | 'emom' | 'forTime' | 'intervals';

export type PlanOptions = {
  modality: Modality;
  blocks: BlockKind[];
  format: WodFormat;
  /** Se reparten entre los días, repitiendo si hay menos y juntándose si hay más. */
  focus: Focus[];
  days: number;
  minutes: number;
  level: Level;
  gear: Gear[];
};

export type Item = { name: string; dose: string };

/** Cómo se dosifican los ejercicios del bloque; hace falta para cambiar uno suelto. */
type Scheme =
  | { type: 'sets'; sets: number; reps: string; effort: string; barbell?: string }
  | { type: 'rounds'; run?: string }
  | { type: 'none' };

export type Block = {
  kind: BlockKind;
  title: string;
  detail: string;
  minutes: number;
  format?: Exclude<WodFormat, 'any'>;
  scheme: Scheme;
  items: Item[];
};
export type PlanSession = { focus: Focus[]; blocks: Block[] };

export const modalityLabel: Record<Modality, string> = {
  barre: 'Barre', mat: 'Pilates suelo', reformer: 'Pilates reformer', yoga: 'Yoga',
  crossfit: 'CrossFit', hyrox: 'Hyrox', functional: 'Funcional', gym: 'Gimnasio', calisthenics: 'Calistenia',
};
export const blockLabel: Record<BlockKind, string> = {
  warmup: 'Calentamiento', skill: 'Técnica', strength: 'Fuerza', accessory: 'Accesorios', wod: 'WOD',
  arms: 'Brazos y espalda', legs: 'Piernas', glutes: 'Glúteo', core: 'Core', cooldown: 'Vuelta a la calma',
  flow: 'Saludos al sol', standing: 'Posturas de pie', balance: 'Equilibrios', floor: 'Posturas en el suelo',
};
/** «WOD» solo se dice en CrossFit: en lo demás es la parte principal. El yoga empieza y acaba a su manera. */
export const blockName = (kind: BlockKind, modality: Modality) => {
  if (modality === 'yoga' && kind === 'warmup') return 'Respiración y calentamiento';
  if (modality === 'yoga' && kind === 'cooldown') return 'Relajación final';
  return kind === 'wod' && modality !== 'crossfit' ? 'Parte principal' : blockLabel[kind];
};
export const formatLabel: Record<WodFormat, string> = {
  any: 'Sorpréndeme', amrap: 'AMRAP', emom: 'EMOM', forTime: 'Por tiempo', intervals: 'Intervalos',
};
export const focusLabel: Record<Focus, string> = {
  full: 'Cuerpo entero', upper: 'Parte superior', lower: 'Parte inferior', push: 'Empuje', pull: 'Tirón',
  chest: 'Pecho', back: 'Espalda', shoulders: 'Hombro', arms: 'Brazos', quads: 'Cuádriceps',
  posterior: 'Glúteo y femoral', core: 'Core', cardio: 'Resistencia',
};
export const levelLabel: Record<Level, string> = { 1: 'Principiante', 2: 'Intermedio', 3: 'Avanzado' };
export const gearLabel: Record<Gear, string> = {
  barbell: 'Barra', dumbbell: 'Mancuernas', kettlebell: 'Kettlebell', rig: 'Dominadas y anillas', box: 'Cajón',
  ball: 'Balón y saco', cardio: 'Remo, bici y comba', sled: 'Trineo', machines: 'Máquinas y poleas',
  light: 'Pesas ligeras', ring: 'Aro', softball: 'Pelota pequeña', band: 'Banda elástica', brick: 'Bloque de yoga', strap: 'Cinturón de yoga',
};

/** El orden en que se entrena. */
export const blockOrder: BlockKind[] = ['warmup', 'skill', 'strength', 'accessory', 'wod', 'arms', 'legs', 'glutes', 'flow', 'standing', 'balance', 'core', 'floor', 'cooldown'];

/** Barre, pilates y yoga: con sus ejercicios, sin WOD, y sin mezclarse con lo demás. */
export const studioModalities: Modality[] = ['barre', 'mat', 'reformer', 'yoga'];
const isStudio = (modality: Modality) => studioModalities.includes(modality);

/** Lo que se ofrece primero en cada tipo de centro. */
export const modalitiesOf: Record<'box' | 'gym' | 'studio', Modality[]> = {
  studio: studioModalities,
  gym: ['functional', 'hyrox', 'gym', 'calisthenics'],
  box: ['crossfit', 'hyrox', 'functional', 'calisthenics'],
};

const STUDIO_BLOCKS: BlockKind[] = ['arms', 'legs', 'glutes', 'flow', 'standing', 'balance', 'floor'];
const STUDIO_GEAR: Gear[] = ['light', 'ring', 'softball', 'band', 'brick', 'strap'];
/** Lo que se puede elegir en cada modalidad. */
export const blocksFor = (modality: Modality) => (isStudio(modality)
  ? presets[modality].blocks : blockOrder.filter((k) => !STUDIO_BLOCKS.includes(k)));
export const gearFor = (modality: Modality) => (isStudio(modality)
  ? presets[modality].gear : (Object.keys(gearLabel) as Gear[]).filter((g) => !STUDIO_GEAR.includes(g)));
export const focusesFor = (modality: Modality): Focus[] => {
  if (modality === 'yoga') return ['full', 'upper', 'lower', 'back', 'core'];
  return isStudio(modality) ? ['full', 'upper', 'lower', 'posterior', 'core'] : Object.keys(focusLabel) as Focus[];
};

/** Lo habitual de cada modalidad, para no tener que elegirlo todo. */
export const presets: Record<Modality, { blocks: BlockKind[]; gear: Gear[] }> = {
  barre: { blocks: ['warmup', 'arms', 'legs', 'glutes', 'core', 'cooldown'], gear: ['light', 'softball', 'band'] },
  mat: { blocks: ['warmup', 'arms', 'legs', 'glutes', 'core', 'cooldown'], gear: ['ring', 'softball', 'band'] },
  reformer: { blocks: ['warmup', 'arms', 'legs', 'glutes', 'core', 'cooldown'], gear: [] },
  yoga: { blocks: ['warmup', 'flow', 'standing', 'balance', 'core', 'floor', 'cooldown'], gear: ['brick', 'strap'] },
  crossfit: { blocks: ['warmup', 'strength', 'wod', 'cooldown'], gear: ['barbell', 'dumbbell', 'kettlebell', 'rig', 'box', 'ball', 'cardio'] },
  hyrox: { blocks: ['warmup', 'strength', 'wod', 'cooldown'], gear: ['barbell', 'dumbbell', 'kettlebell', 'box', 'ball', 'cardio', 'sled'] },
  functional: { blocks: ['warmup', 'strength', 'wod', 'core', 'cooldown'], gear: ['dumbbell', 'kettlebell', 'rig', 'box', 'ball', 'cardio'] },
  gym: { blocks: ['warmup', 'strength', 'accessory', 'core', 'cooldown'], gear: ['barbell', 'dumbbell', 'rig', 'cardio', 'machines'] },
  calisthenics: { blocks: ['warmup', 'skill', 'strength', 'wod', 'cooldown'], gear: ['rig', 'box'] },
};

const UPPER: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps'];
const LOWER: Muscle[] = ['quads', 'posterior'];
export const focusMuscles: Record<Focus, Muscle[]> = {
  full: [...LOWER, ...UPPER, 'core', 'cardio'],
  upper: UPPER,
  lower: LOWER,
  push: ['chest', 'shoulders', 'triceps'],
  pull: ['back', 'biceps'],
  chest: ['chest'],
  back: ['back'],
  shoulders: ['shoulders'],
  arms: ['biceps', 'triceps'],
  quads: ['quads'],
  posterior: ['posterior'],
  core: ['core'],
  cardio: ['cardio'],
};

type Random = () => number;

function seeded(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const oneOf = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)];
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

type Context = {
  options: PlanOptions;
  muscles: Muscle[];
  random: Random;
  /** Veces que ha salido cada ejercicio en los demás días del planning. */
  seen: Map<string, number>;
  /** Ejercicios de esta sesión: no se repiten. */
  used: Set<string>;
};

type Query = { kind: BlockKind; count: number; muscles?: Muscle[]; filter?: (e: Exercise) => boolean };

/** Lo que hace peor opción a un ejercicio aunque encaje. */
function drawback(e: Exercise, kind: BlockKind, modality: Modality): number {
  // Primero lo propio de la clase, como la barra en barre; los estiramientos son comunes.
  if (isStudio(modality)) return kind !== 'cooldown' && e.modalities[0] !== modality ? 0.5 : 0;
  // Con carga antes que sin ella, y en CrossFit, con barra.
  if (kind === 'strength' && modality !== 'calisthenics') {
    return e.gear ? (modality === 'crossfit' && e.gear !== 'barbell' ? 0.5 : 0) : 1.5;
  }
  if (kind === 'accessory' && modality === 'gym') return e.gear ? 0 : 1.5;
  // Primero las estaciones de la competición.
  return kind === 'wod' && modality === 'hyrox' && e.modalities[0] !== 'hyrox' ? 0.5 : 0;
}

/**
 * Elige ejercicios. El material y el nivel se respetan siempre; el enfoque y la modalidad se
 * relajan, en ese orden de importancia, cuando no hay suficientes.
 */
function pick(context: Context, { kind, count, muscles = context.muscles, filter = () => true }: Query): Exercise[] {
  const { options, random, seen, used } = context;
  const candidates = exercises
    .filter((e) => e.blocks.includes(kind) && !used.has(e.name) && filter(e)
      && (isStudio(options.modality) ? e.modalities.includes(options.modality) : e.modalities.some((m) => !isStudio(m)))
      && (!e.gear || options.gear.includes(e.gear))
      && e.minLevel <= options.level && e.maxLevel >= options.level)
    .map((e) => {
      const focus = muscles.includes(e.muscles[0]) ? 0 : e.muscles.some((m) => muscles.includes(m)) ? 2 : 4;
      return { e, tier: focus + (e.modalities.includes(options.modality) ? 0 : 1) + drawback(e, kind, options.modality), luck: random() };
    });
  const picked: Exercise[] = [];
  const load = new Map<Muscle, number>();
  while (picked.length < count && candidates.length) {
    // Dentro de lo que encaja igual de bien: músculos variados y ejercicios que no hayan salido otro día.
    const score = (c: (typeof candidates)[number]) =>
      c.tier * 100 + (load.get(c.e.muscles[0]) ?? 0) * 10 + (seen.get(c.e.name) ?? 0) * 5 + c.luck;
    const best = candidates.reduce((a, b) => (score(b) < score(a) ? b : a));
    candidates.splice(candidates.indexOf(best), 1);
    picked.push(best.e);
    used.add(best.e.name);
    load.set(best.e.muscles[0], (load.get(best.e.muscles[0]) ?? 0) + 1);
  }
  return picked;
}

const LEVEL_FACTOR: Record<Level, number> = { 1: 0.7, 2: 1, 3: 1.25 };

function amountOf(e: Exercise, level: Level): string {
  const suffix = e.unit && ` ${e.unit}`;
  if (level === 2) return `${e.amount}${suffix}`;
  const raw = e.amount * LEVEL_FACTOR[level];
  const step = e.unit === 'm' ? (e.amount >= 100 ? 50 : 5) : e.unit === 's' ? 5 : e.amount >= 20 ? 5 : e.amount >= 10 ? 2 : 1;
  return `${Math.max(step, Math.round(raw / step) * step)}${suffix}`;
}

function doseOf(e: Exercise, block: Pick<Block, 'kind' | 'scheme'>, level: Level): string {
  const { scheme } = block;
  const load = block.kind === 'wod' && e.loads ? `${e.loads[level - 1]} kg` : '';
  if (scheme.type === 'none') return load;
  if (scheme.type === 'sets') {
    if (e.unit) return `${scheme.sets} x ${amountOf(e, level)}`;
    // Los levantamientos técnicos, siempre a pocas repeticiones.
    if (block.kind === 'strength' && e.gear === 'barbell' && e.blocks.includes('skill')) return `${scheme.sets} x 3, al 70-80 % de tu RM`;
    const effort = e.gear === 'barbell' && scheme.barbell ? scheme.barbell : scheme.effort;
    return [`${scheme.sets} x ${scheme.reps}`, effort].filter(Boolean).join(', ');
  }
  const amount = scheme.run && e.name === 'Carrera' ? scheme.run : amountOf(e, level);
  const text = e.unit || (scheme.run && e.name === 'Carrera') ? amount : `${amount} reps`;
  if (e.cue) return `${text}${/^(por|y) /.test(e.cue) ? '' : ','} ${e.cue}`;
  return load ? `${text}, ${load}` : text;
}

function makeBlock(block: Omit<Block, 'items'>, chosen: Exercise[], level: Level): Block {
  return { ...block, items: chosen.map((e) => ({ name: e.name, dose: doseOf(e, block, level) })) };
}

const EFFORT: Record<Level, string> = { 1: 'deja 3 reps en reserva', 2: 'deja 2 reps en reserva', 3: 'deja 1 rep en reserva' };

/** Un bloque de barre, pilates o yoga: los ejercicios seguidos, en una o varias vueltas. */
function studioBlock(kind: BlockKind, muscles?: Muscle[]) {
  return (context: Context, minutes: number): Block => {
    const chosen = pick(context, { kind, count: clamp(Math.round(minutes / 2.5), 2, 6), muscles });
    const rounds = clamp(Math.floor((minutes * 60) / chosen.reduce((sum, e) => sum + e.seconds, 0)), 1, 3);
    const pace = context.options.modality === 'yoga' ? 'enlazando las posturas con la respiración' : 'con control y sin prisa';
    return makeBlock({
      kind, title: blockLabel[kind], minutes, scheme: { type: 'rounds' },
      detail: `${rounds === 1 ? 'Una vuelta' : `${rounds} vueltas`}, ${pace}:`,
    }, chosen, context.options.level);
  };
}

const builders: Record<BlockKind, (context: Context, minutes: number) => Block> = {
  arms: studioBlock('arms', ['back', 'shoulders', 'biceps', 'triceps', 'chest']),
  legs: studioBlock('legs', ['quads', 'posterior']),
  glutes: studioBlock('glutes', ['posterior']),

  flow(context, minutes) {
    return makeBlock({
      kind: 'flow', title: blockLabel.flow, minutes, scheme: { type: 'rounds' },
      detail: 'Un movimiento con cada inhalación y cada exhalación:',
    }, pick(context, { kind: 'flow', count: clamp(Math.round(minutes / 4), 1, 4) }), context.options.level);
  },
  standing: studioBlock('standing', ['quads', 'posterior']),
  balance: studioBlock('balance'),
  floor: studioBlock('floor', ['back', 'posterior', 'core']),

  warmup(context, minutes) {
    if (isStudio(context.options.modality)) {
      return makeBlock({
        kind: 'warmup', title: blockName('warmup', context.options.modality), minutes, scheme: { type: 'rounds' },
        detail: 'Movimientos suaves, al ritmo de la respiración:',
      }, pick(context, { kind: 'warmup', count: clamp(Math.round(minutes / 2), 3, 5) }), context.options.level);
    }
    const rounds = minutes >= 7 ? 2 : 1;
    const easy = clamp(Math.round(minutes / 3), 1, 5);
    const start = context.options.gear.includes('cardio')
      ? 'de remo, bici o carrera suave' : 'de carrera suave o jumping jacks';
    return makeBlock({
      kind: 'warmup', title: blockLabel.warmup, minutes, scheme: { type: 'rounds' },
      detail: `${easy} min ${start} y después ${rounds === 1 ? '1 ronda' : `${rounds} rondas`} de:`,
    }, pick(context, { kind: 'warmup', count: minutes >= 7 ? 4 : 3 }), context.options.level);
  },

  skill(context, minutes) {
    return makeBlock({
      kind: 'skill', title: blockLabel.skill, minutes,
      scheme: { type: 'sets', sets: minutes >= 10 ? 5 : 4, reps: '3-5', effort: '' },
      detail: 'Busca calidad, no cansancio. Descansa lo que necesites entre series.',
    }, pick(context, { kind: 'skill', count: minutes >= 10 ? 2 : 1 }), context.options.level);
  },

  strength(context, minutes) {
    const { options: { modality, level }, random } = context;
    const heavy = modality === 'crossfit' || modality === 'gym';
    const count = minutes >= (modality === 'crossfit' ? 24 : 16) ? 2 : 1;
    const [reps, percent] = oneOf(random, level === 1
      ? [['8', ''], ['6', '']]
      : heavy ? [['5', '75-80 %'], ['3', '80-85 %'], ['6', '70-75 %'], ['8', '65-70 %']]
        : [['8', '65-70 %'], ['6', '70-75 %'], ['10', '60-65 %']]);
    return makeBlock({
      kind: 'strength', title: blockLabel.strength, minutes,
      scheme: {
        type: 'sets', sets: clamp(Math.floor(minutes / count / 3), 3, 6), reps, effort: EFFORT[level],
        barbell: percent && `al ${percent} de tu RM`,
      },
      detail: 'Haz antes un par de series ligeras. Descansa unos 2 min entre series.',
    }, pick(context, { kind: 'strength', count }), level);
  },

  accessory(context, minutes) {
    const { options, random } = context;
    return makeBlock({
      kind: 'accessory', title: blockLabel.accessory, minutes,
      scheme: { type: 'sets', sets: 3, reps: oneOf(random, ['8-10', '10-12', '12-15']), effort: '' },
      detail: 'Descansa 60-90 s entre series. Las últimas repeticiones tienen que costar.',
    }, pick(context, { kind: 'accessory', count: clamp(Math.floor(minutes / 5), 1, 6) }), options.level);
  },

  wod: buildWod,

  core(context, minutes) {
    if (isStudio(context.options.modality)) return studioBlock('core', ['core'])(context, minutes);
    const rounds = minutes >= 6 ? 3 : 2;
    return makeBlock({
      kind: 'core', title: blockLabel.core, minutes, scheme: { type: 'rounds' },
      detail: `${rounds} rondas, con 30 s de descanso entre rondas:`,
    }, pick(context, { kind: 'core', count: minutes >= 9 ? 3 : 2, muscles: ['core'] }), context.options.level);
  },

  cooldown(context, minutes) {
    if (context.options.modality === 'yoga') {
      const rest = Math.max(2, Math.round(minutes / 2));
      const block = makeBlock({
        kind: 'cooldown', title: blockName('cooldown', 'yoga'), minutes, scheme: { type: 'rounds' },
        detail: 'Suelta cada postura despacio y deja que la respiración vuelva a su ritmo:',
      }, pick(context, { kind: 'cooldown', count: clamp(Math.floor((minutes - rest) / 1.2), 1, 4), filter: (e) => e.name !== SAVASANA }), 2);
      return { ...block, items: [...block.items, { name: SAVASANA, dose: `${rest} min` }] };
    }
    return makeBlock({
      kind: 'cooldown', title: blockLabel.cooldown, minutes, scheme: { type: 'rounds' },
      detail: 'Respira despacio y aguanta cada postura, por los dos lados si toca:',
    }, pick(context, { kind: 'cooldown', count: clamp(minutes - 1, 2, 5) }), 2);
  },
};

function buildWod(context: Context, minutes: number): Block {
  const { options, random } = context;
  const { level } = options;
  const format = options.format === 'any'
    ? oneOf(random, options.modality === 'hyrox' ? ['forTime', 'forTime', 'amrap', 'emom'] as const : ['amrap', 'forTime', 'emom', 'intervals'] as const)
    : options.format;
  // En Hyrox se corre entre estaciones, salvo en los formatos marcados por el reloj.
  const race = options.modality === 'hyrox' && (format === 'forTime' || format === 'amrap');
  const runMeters = minutes >= 25 ? 800 : 400;
  const base = { kind: 'wod' as const, title: `${blockName('wod', options.modality)} · ${formatLabel[format]}`, format };

  const choose = (count: number, fits: (e: Exercise) => boolean = () => true) => {
    const running = race ? pick(context, { kind: 'wod', count: 1, filter: (e) => e.name === 'Carrera' }) : [];
    // Uno de cardio en los WOD de tres o más; el resto, de lo que se quiere trabajar.
    const cardio = !race && count >= 3
      ? pick(context, { kind: 'wod', count: 1, muscles: ['cardio'], filter: fits }) : [];
    const focused = !race && context.muscles.includes('cardio') && context.muscles.length > 1
      ? context.muscles.filter((m) => m !== 'cardio') : context.muscles;
    return [...running, ...pick(context, { kind: 'wod', count: count - running.length - cardio.length, muscles: focused, filter: fits }), ...cardio];
  };

  if (format === 'emom') {
    const count = oneOf(random, [2, 3, 4, 5].filter((n) => minutes % n <= 1 && minutes / n >= 2));
    const rounds = Math.floor(minutes / count);
    return makeBlock({
      ...base, minutes: count * rounds, scheme: { type: 'rounds' },
      detail: `EMOM ${count * rounds} min: un ejercicio cada minuto, ${rounds} vueltas. Descansa lo que sobre del minuto.`,
    }, choose(count, (e) => e.seconds <= 45), level);
  }

  if (format === 'intervals') {
    const [work, rest] = oneOf(random, [[40, 20], [30, 30], [20, 10]]);
    const slots = Math.floor((minutes * 60) / (work + rest));
    const count = Math.min(oneOf(random, slots >= 12 ? [3, 4, 5] : [2, 3]), Math.floor(slots / 2));
    const rounds = Math.floor(slots / count);
    return makeBlock({
      ...base, minutes: Math.round((count * rounds * (work + rest)) / 60), scheme: { type: 'none' },
      detail: `${work} s de trabajo y ${rest} s de descanso, ${rounds} vueltas. Suma todas las repeticiones.`,
    }, choose(count, (e) => !e.unit), level);
  }

  const count = clamp(Math.round(minutes / 5) + (random() < 0.5 ? 1 : 0), race ? 3 : 2, 5);
  const chosen = choose(count);
  const scheme: Scheme = race ? { type: 'rounds', run: `${runMeters} m` } : { type: 'rounds' };
  if (format === 'amrap') {
    return makeBlock({
      ...base, minutes, scheme, detail: `AMRAP ${minutes} min: todas las rondas que puedas de:`,
    }, chosen, level);
  }

  if (!race && count === 2 && chosen.every((e) => !e.unit && e.amount >= 8)) {
    const ladder = level === 1 ? '15-12-9' : '21-15-9';
    const limit = Math.min(minutes, 12);
    return makeBlock({
      ...base, minutes: limit, scheme: { type: 'none' },
      detail: `${ladder} repeticiones de cada ejercicio, lo más rápido que puedas. Límite: ${limit} min.`,
    }, chosen, level);
  }
  const roundSeconds = chosen.reduce((sum, e) => sum + 10 + (race && e.name === 'Carrera' ? runMeters * 0.33 : e.seconds), 0);
  const rounds = clamp(Math.floor((minutes * 60 * 0.85) / roundSeconds), 1, 10);
  return makeBlock({
    ...base, minutes, scheme,
    detail: `${rounds === 1 ? '1 ronda' : `${rounds} rondas`} lo más rápido que puedas. Límite: ${minutes} min.`,
  }, chosen, level);
}

const WEIGHT: Record<BlockKind, number> = { warmup: 10, skill: 10, strength: 20, accessory: 18, wod: 17, arms: 15, legs: 15, glutes: 15, core: 7, cooldown: 5, flow: 12, standing: 16, balance: 9, floor: 14 };
const LIMITS: Record<BlockKind, [min: number, max: number]> = {
  warmup: [4, 15], skill: [5, 20], strength: [8, 40], accessory: [5, 40], wod: [6, 25], arms: [4, 30], legs: [4, 30], glutes: [4, 30], core: [4, 12], cooldown: [3, 10],
  flow: [4, 20], standing: [4, 30], balance: [4, 20], floor: [4, 30],
};

const FOCUS_BLOCKS: Partial<Record<Focus, BlockKind[]>> = {
  upper: ['arms', 'flow'], lower: ['legs', 'glutes', 'standing'], posterior: ['glutes'], back: ['floor'], core: ['core'],
};

/** Reparte el tiempo entre los bloques. Lo que no cabe en uno por su máximo pasa a los demás. */
function shareMinutes({ blocks, minutes, modality }: PlanOptions, focus: Focus[]): Map<BlockKind, number> {
  const kinds = blockOrder.filter((k) => blocks.includes(k));
  const weight = (k: BlockKind) => {
    if (k === 'wod' && modality === 'hyrox') return 30;
    // La relajación del final es parte de la clase de yoga.
    if (k === 'cooldown' && modality === 'yoga') return 9;
    if (!isStudio(modality) || k === 'warmup' || k === 'cooldown') return WEIGHT[k];
    // En barre, pilates y yoga se trabaja todo en cada clase: el enfoque se lleva más tiempo.
    const asked = focus.some((f) => f !== 'full' && FOCUS_BLOCKS[f]?.includes(k));
    return (k === 'core' ? 12 : WEIGHT[k]) * (asked ? 2.5 : 1);
  };
  const max = (k: BlockKind) => (k === 'wod' && modality === 'hyrox' ? 45 : k === 'core' && isStudio(modality) ? 30 : LIMITS[k][1]);
  const result = new Map<BlockKind, number>();
  let open = kinds;
  let left = minutes;
  for (;;) {
    const total = open.reduce((sum, k) => sum + weight(k), 0);
    const outside = open.filter((k) => {
      const share = (left * weight(k)) / total;
      return share < LIMITS[k][0] || share > max(k);
    });
    if (!outside.length) {
      for (const k of open) result.set(k, Math.floor((left * weight(k)) / total));
      return result;
    }
    for (const k of outside) result.set(k, clamp(Math.floor((left * weight(k)) / total), LIMITS[k][0], max(k)));
    open = open.filter((k) => !outside.includes(k));
    left = Math.max(0, minutes - [...result.values()].reduce((a, b) => a + b, 0));
  }
}

const musclesOf = (focus: Focus[]) => [...new Set(focus.flatMap((f) => focusMuscles[f]))];

function contextFor(options: PlanOptions, sessions: PlanSession[], index: number, focus: Focus[], random: Random, skip?: Block): Context {
  const seen = new Map<string, number>();
  const used = new Set<string>();
  sessions.forEach((session, i) => session.blocks.forEach((block) => {
    if (block === skip) return;
    for (const { name } of block.items) {
      if (i === index) used.add(name);
      else seen.set(name, (seen.get(name) ?? 0) + 1);
    }
  }));
  return { options, muscles: musclesOf(focus), random, seen, used };
}

export function generatePlan(options: PlanOptions, seed: number): PlanSession[] {
  const random = seeded(seed);
  // Primero los bloques que mandan, para que el calentamiento no les quite ejercicios.
  const priority: BlockKind[] = ['strength', 'wod', 'skill', 'accessory', 'legs', 'glutes', 'arms', 'flow', 'standing', 'balance', 'floor', 'core', 'warmup', 'cooldown'];
  const sessions: PlanSession[] = [];
  for (let day = 0; day < options.days; day++) {
    const focus = options.focus.length > options.days
      ? options.focus.filter((_, i) => i % options.days === day) : [options.focus[day % options.focus.length]];
    const context = contextFor(options, sessions, day, focus, random);
    const time = shareMinutes(options, focus);
    const blocks = priority.filter((k) => time.has(k)).map((k) => builders[k](context, time.get(k)!));
    blocks.sort((a, b) => blockOrder.indexOf(a.kind) - blockOrder.indexOf(b.kind));
    sessions.push({ focus, blocks });
  }
  return sessions;
}

const replaceBlock = (sessions: PlanSession[], s: number, b: number, block: Block) =>
  sessions.map((session, i) => (i !== s ? session : {
    ...session, blocks: session.blocks.map((old, j) => (j === b ? block : old)),
  }));

/** Otra versión de un bloque, sin tocar el resto. */
export function rerollBlock(options: PlanOptions, sessions: PlanSession[], s: number, b: number, seed: number): PlanSession[] {
  const { focus, blocks } = sessions[s];
  const old = blocks[b];
  const context = contextFor(options, sessions, s, focus, seeded(seed), old);
  // Los ejercicios que se quitan cuentan como vistos: así salen otros si los hay.
  for (const { name } of old.items) context.seen.set(name, (context.seen.get(name) ?? 0) + 2);
  return replaceBlock(sessions, s, b, builders[old.kind](context, shareMinutes(options, focus).get(old.kind) ?? old.minutes));
}

/** Cambia un ejercicio por otro parecido. Si no hay alternativa, lo deja igual. */
export function swapItem(options: PlanOptions, sessions: PlanSession[], s: number, b: number, i: number, seed: number): PlanSession[] {
  const { focus, blocks } = sessions[s];
  const block = blocks[b];
  const current = exercises.find((e) => e.name === block.items[i].name);
  const context = contextFor(options, sessions, s, focus, seeded(seed));
  const [next] = pick(context, {
    kind: block.kind, count: 1,
    muscles: current && [current.muscles[0]],
    filter: (e) => block.kind !== 'wod'
      || (block.format === 'emom' ? e.seconds <= 45 : block.scheme.type === 'none' ? !e.unit : true),
  });
  if (!next) return sessions;
  const level = block.kind === 'cooldown' ? 2 : options.level;
  return replaceBlock(sessions, s, b, {
    ...block, items: block.items.map((item, j) => (j === i ? { name: next.name, dose: doseOf(next, block, level) } : item)),
  });
}

export const sessionMinutes = (session: PlanSession) => session.blocks.reduce((sum, b) => sum + b.minutes, 0);

export const focusText = (focus: Focus[]) => focus.map((f) => focusLabel[f]).join(' + ');

/** Un planning guardado, tal como se publica: título, texto y forma de puntuar. */
export function toWod(options: PlanOptions, session: PlanSession) {
  const wod = session.blocks.find((b) => b.kind === 'wod');
  const scores = { amrap: 'rounds_reps', forTime: 'time', intervals: 'reps', emom: 'none' } as const;
  return {
    title: `${modalityLabel[options.modality]}: ${focusText(session.focus).toLowerCase()}`.slice(0, 80),
    description: session.blocks.map((b) => [
      `${b.title.toUpperCase()} (${b.minutes} min)`,
      b.detail,
      ...b.items.map((item) => `• ${item.name}${item.dose && `: ${item.dose}`}`),
    ].join('\n')).join('\n\n').slice(0, 4000),
    score_type: wod?.format ? scores[wod.format] : 'none' as const,
  };
}

/** Lo principal de una sesión, para distinguir dos plannings del mismo tipo: «Thruster, Remo y Burpee». */
export function sessionGist(session: PlanSession) {
  const main = session.blocks.find((b) => b.kind === 'wod')
    ?? session.blocks.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  return main.items.slice(0, 3).map((item) => item.name).join(', ');
}
