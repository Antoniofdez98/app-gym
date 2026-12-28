/** Catálogo de ejercicios del generador de plannings. */

export type Modality = 'barre' | 'mat' | 'reformer' | 'yoga' | 'crossfit' | 'hyrox' | 'functional' | 'gym' | 'calisthenics';
export type Muscle = 'quads' | 'posterior' | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'core' | 'cardio';
export type Gear = 'barbell' | 'dumbbell' | 'kettlebell' | 'rig' | 'box' | 'cardio' | 'machines' | 'sled' | 'ball'
  | 'light' | 'ring' | 'softball' | 'band' | 'brick' | 'strap';
export type BlockKind = 'warmup' | 'skill' | 'strength' | 'accessory' | 'wod' | 'arms' | 'legs' | 'glutes'
  | 'flow' | 'standing' | 'balance' | 'floor' | 'core' | 'cooldown';
export type Level = 1 | 2 | 3;

export type Exercise = {
  /** Lo identifica: no puede repetirse. */
  name: string;
  /** La primera es de la que es más propio. */
  modalities: Modality[];
  blocks: BlockKind[];
  /** El primero es el que más trabaja. */
  muscles: Muscle[];
  gear: Gear | null;
  minLevel: Level;
  maxLevel: Level;
  /** Trabajo de una ronda en nivel intermedio. Sin unidad son repeticiones. */
  amount: number;
  unit: '' | 'm' | 'cal' | 's' | 'respiraciones' | 'veces';
  /** Lo que se tarda en hacerlo, para calcular las rondas. */
  seconds: number;
  /** Peso del WOD en kg, hombre/mujer, para cada nivel. */
  loads?: [string, string, string];
  /** Lo que acompaña a las repeticiones en barre, pilates y yoga: «por lado», «carga ligera»… */
  cue?: string;
};

/** Con la que se acaba siempre en yoga. */
export const SAVASANA = 'Savasana, tumbado y sin moverte';

const MODALITIES: Record<string, Modality> = {
  C: 'crossfit', H: 'hyrox', F: 'functional', G: 'gym', K: 'calisthenics',
  B: 'barre', P: 'mat', R: 'reformer', Y: 'yoga',
};
const BLOCKS: Record<string, BlockKind> = {
  w: 'warmup', k: 'skill', s: 'strength', a: 'accessory', m: 'wod', c: 'core', t: 'cooldown',
  b: 'arms', l: 'legs', g: 'glutes', f: 'flow', p: 'standing', q: 'balance', u: 'floor',
};

function row(
  name: string, modalities: string, blocks: string, muscles: string, gear: Gear | null, levels: string,
  amount = '10', seconds = 35, loads?: [string, string, string],
): Exercise {
  const [, value, unit] = amount.match(/^(\d+)(m|cal|s)?$/)!;
  return {
    name,
    modalities: [...modalities].map((x) => MODALITIES[x]),
    blocks: [...blocks].map((x) => BLOCKS[x]),
    muscles: muscles.split(' ') as Muscle[],
    gear,
    minLevel: Number(levels[0]) as Level,
    maxLevel: Number(levels[1]) as Level,
    amount: Number(value),
    unit: (unit ?? '') as Exercise['unit'],
    seconds,
    loads,
  };
}

/** Una postura de yoga: se mide en respiraciones, de unos seis segundos. Con «por lado» se tarda el doble. */
function yoga(name: string, blocks: string, muscles: string, levels: string, breaths: number, cue = '', gear: Gear | null = null): Exercise {
  const seconds = (breaths * 6 + 10) * (cue.includes('por lado') ? 2 : 1);
  return { ...row(name, 'Y', blocks, muscles, gear, levels, String(breaths), seconds), unit: 'respiraciones', cue };
}
/** Una secuencia de yoga, que se repite unas cuantas veces. */
function flow(name: string, muscles: string, levels: string, times: number, secondsEach: number): Exercise {
  return { ...row(name, 'Y', 'f', muscles, null, levels, String(times), times * secondsEach), unit: 'veces' };
}

/** Un ejercicio de barre o pilates. Con «por lado» se tarda el doble. */
function studio(
  name: string, modalities: string, blocks: string, muscles: string, levels: string, amount: string, cue = '', gear: Gear | null = null,
): Exercise {
  const hold = amount.endsWith('s') ? parseInt(amount, 10) : 40;
  return { ...row(name, modalities, blocks, muscles, gear, levels, amount, (hold + 10) * (cue.includes('por lado') ? 2 : 1)), cue };
}

// Modalidades: C crossfit, H hyrox, F funcional, G gimnasio, K calistenia, B barre, P pilates suelo, R pilates reformer, Y yoga.
// Bloques: w calentamiento, k técnica, s fuerza, a accesorios, m WOD, c core, t vuelta a la calma;
// en barre y pilates, además, b brazos y espalda, l piernas y g glúteo;
// en yoga, f saludos al sol, p posturas de pie, q equilibrios y u suelo.
// Niveles: de 1 (principiante) a 3 (avanzado), mínimo y máximo.
export const exercises: Exercise[] = [
  // --- Pierna: cuádriceps
  row('Sentadilla trasera', 'CFHG', 's', 'quads posterior', 'barbell', '13'),
  row('Sentadilla frontal', 'CFG', 's', 'quads core', 'barbell', '23'),
  row('Overhead squat', 'C', 'ks', 'quads shoulders', 'barbell', '33'),
  row('Sentadilla goblet', 'FHG', 'sam', 'quads core', 'kettlebell', '12', '12', 35, ['16/12', '20/16', '24/16']),
  row('Sentadilla goblet con mancuerna', 'FHG', 'sam', 'quads core', 'dumbbell', '12', '12', 35, ['15/10', '22,5/15', '30/20']),
  row('Sentadilla búlgara con mancuernas', 'CFHG', 'sa', 'quads posterior', 'dumbbell', '23'),
  row('Sentadilla búlgara', 'FK', 'sa', 'quads posterior', null, '13'),
  row('Sentadillas', 'CFK', 'wm', 'quads', null, '13', '20', 35),
  row('Sentadillas con salto', 'FKH', 'm', 'quads cardio', null, '13', '15', 35),
  row('Pistol squats alternas', 'CK', 'ksm', 'quads core', null, '33', '10', 35),
  row('Sentadilla al cajón a una pierna', 'KF', 'sk', 'quads posterior', 'box', '12'),
  row('Shrimp squat asistida', 'K', 'ks', 'quads', null, '23'),
  row('Sentadilla isométrica en la pared', 'FK', 'a', 'quads', null, '12', '40s', 45),
  row('Prensa de piernas', 'G', 'sa', 'quads posterior', 'machines', '13'),
  row('Sentadilla hack', 'G', 'sa', 'quads', 'machines', '23'),
  row('Extensión de cuádriceps', 'G', 'a', 'quads', 'machines', '13'),
  row('Zancadas con mancuernas', 'CFHG', 'am', 'quads posterior', 'dumbbell', '13', '16', 40, ['2x10/2x5', '2x15/2x10', '2x22,5/2x15']),
  row('Zancadas alternas', 'FKH', 'wam', 'quads posterior', null, '12', '20', 40),
  row('Zancadas con saco', 'H', 'sm', 'quads posterior', 'ball', '13', '40m', 55, ['10/5', '20/10', '30/20']),
  row('Zancadas con salto', 'KFH', 'm', 'quads cardio', null, '23', '16', 35),
  row('Subidas al cajón', 'CFHK', 'am', 'quads posterior', 'box', '13', '16', 40),
  row('Saltos al cajón', 'CF', 'm', 'quads cardio', 'box', '13', '12', 35),
  row('Wall balls', 'HCF', 'm', 'quads shoulders', 'ball', '13', '15', 35, ['6/4', '9/6', '9/6']),
  row('Thrusters', 'C', 'm', 'quads shoulders', 'barbell', '13', '10', 35, ['30/20', '43/30', '43/30']),
  row('Thrusters con mancuernas', 'CFH', 'm', 'quads shoulders', 'dumbbell', '13', '10', 35, ['2x10/2x6', '2x15/2x10', '2x22,5/2x15']),
  row('Empuje de trineo', 'HF', 'sm', 'quads posterior', 'sled', '13', '25m', 40, ['100/70', '152/102', '202/152']),

  // --- Pierna: glúteo y femoral
  row('Peso muerto', 'CFHG', 's', 'posterior back', 'barbell', '13'),
  row('Peso muerto sumo', 'FG', 's', 'posterior quads', 'barbell', '23'),
  row('Peso muerto rumano', 'CFHG', 'sa', 'posterior', 'barbell', '13'),
  row('Peso muerto rumano con mancuernas', 'FHG', 'sa', 'posterior', 'dumbbell', '13'),
  row('Peso muerto touch and go', 'C', 'm', 'posterior back', 'barbell', '13', '10', 30, ['60/40', '80/55', '100/70']),
  row('Hip thrust', 'FG', 'sa', 'posterior', 'barbell', '13'),
  row('Puente de glúteo a una pierna', 'KFG', 'wsa', 'posterior', null, '13'),
  row('Curl nórdico', 'KCF', 'sa', 'posterior', null, '23', '6'),
  row('Curl femoral', 'G', 'a', 'posterior', 'machines', '13'),
  row('Patada de glúteo en polea', 'G', 'a', 'posterior', 'machines', '13'),
  row('Buenos días con barra', 'CG', 'a', 'posterior', 'barbell', '23'),
  row('Kettlebell swings', 'CFH', 'am', 'posterior shoulders', 'kettlebell', '13', '15', 35, ['16/12', '24/16', '32/24']),
  row('Peso muerto con kettlebell', 'FH', 'sam', 'posterior', 'kettlebell', '12', '12', 30, ['24/16', '32/24', '32/24']),
  row('Peso muerto a una pierna con kettlebell', 'FHK', 'a', 'posterior core', 'kettlebell', '13'),
  row('Clean con kettlebell', 'F', 'm', 'posterior shoulders', 'kettlebell', '13', '12', 35, ['12/8', '16/12', '24/16']),
  row('Puentes de glúteo', 'FKGCH', 'wm', 'posterior', null, '12', '20', 35),
  row('Saltos de longitud', 'HKF', 'm', 'posterior quads', null, '13', '10', 30),
  row('Caminata lateral con banda', 'FG', 'wa', 'posterior', null, '13', '16'),

  // --- Halterofilia
  row('Power clean', 'C', 'ksm', 'posterior back', 'barbell', '23', '8', 35, ['40/30', '50/35', '61/43']),
  row('Clean & jerk', 'C', 'ksm', 'posterior shoulders', 'barbell', '33', '6', 40, ['40/30', '50/35', '61/43']),
  row('Power snatch', 'C', 'km', 'posterior shoulders', 'barbell', '23', '8', 35, ['30/20', '35/25', '43/30']),
  row('Hang clean con pausa', 'C', 'k', 'posterior back', 'barbell', '13'),
  row('Tirón de snatch', 'C', 'k', 'posterior back', 'barbell', '13'),
  row('Snatch con mancuerna, alterno', 'CFH', 'm', 'posterior shoulders', 'dumbbell', '13', '12', 35, ['12,5/7,5', '22,5/15', '30/22,5']),
  row('Devil press', 'CHF', 'm', 'posterior chest shoulders', 'dumbbell', '23', '8', 45, ['2x10/2x6', '2x15/2x10', '2x22,5/2x15']),

  // --- Pecho y tríceps
  row('Press banca', 'CFG', 's', 'chest triceps', 'barbell', '13'),
  row('Press inclinado con barra', 'G', 'sa', 'chest shoulders', 'barbell', '23'),
  row('Press banca agarre cerrado', 'G', 'sa', 'triceps chest', 'barbell', '23'),
  row('Press banca con mancuernas', 'CFHG', 'sa', 'chest triceps', 'dumbbell', '13'),
  row('Press inclinado con mancuernas', 'FG', 'sa', 'chest shoulders', 'dumbbell', '13'),
  row('Aperturas con mancuernas', 'G', 'a', 'chest', 'dumbbell', '13'),
  row('Cruce de poleas', 'G', 'a', 'chest', 'machines', '13'),
  row('Press de pecho en máquina', 'G', 'sa', 'chest triceps', 'machines', '12'),
  row('Flexiones', 'CFKGH', 'wsam', 'chest triceps', null, '13', '12', 30),
  row('Flexiones con las manos elevadas', 'FK', 'sam', 'chest triceps', null, '11', '12', 30),
  row('Flexiones hand release', 'CHF', 'm', 'chest triceps', null, '23', '12', 35),
  row('Flexiones diamante', 'KG', 'sam', 'triceps chest', null, '23', '10', 30),
  row('Flexiones arqueras', 'K', 'ksa', 'chest triceps', null, '33', '8', 35),
  row('Flexiones con palmada', 'K', 'm', 'chest', null, '33', '8', 25),
  row('Fondos en paralelas', 'CKG', 'sam', 'triceps chest', 'rig', '23', '10', 30),
  row('Fondos en anillas', 'CK', 'ksm', 'triceps chest', 'rig', '33', '8', 30),
  row('Fondos en cajón', 'FKC', 'am', 'triceps', 'box', '12', '12', 30),
  row('Fondos en el suelo', 'FKG', 'am', 'triceps', null, '12', '12', 30),
  row('Floor press con kettlebells', 'FH', 'sam', 'chest triceps', 'kettlebell', '13', '12', 35, ['2x12/2x8', '2x16/2x12', '2x24/2x16']),
  row('Extensión de tríceps en polea', 'G', 'a', 'triceps', 'machines', '13'),
  row('Press francés', 'G', 'a', 'triceps', 'barbell', '13'),
  row('Extensión de tríceps con mancuerna', 'GF', 'a', 'triceps', 'dumbbell', '13'),

  // --- Hombro
  row('Press militar', 'CFGH', 's', 'shoulders triceps', 'barbell', '13'),
  row('Push press', 'CFH', 'sm', 'shoulders quads', 'barbell', '13', '10', 30, ['30/20', '43/30', '52/35']),
  row('Push jerk', 'C', 'ks', 'shoulders quads', 'barbell', '23'),
  row('Press de hombro con mancuernas', 'FGH', 'sam', 'shoulders triceps', 'dumbbell', '13', '10', 30, ['2x7,5/2x5', '2x15/2x7,5', '2x20/2x12,5']),
  row('Push press con kettlebell', 'FH', 'sam', 'shoulders triceps', 'kettlebell', '13', '12', 35, ['12/8', '16/12', '24/16']),
  row('Elevaciones laterales', 'G', 'a', 'shoulders', 'dumbbell', '13'),
  row('Elevaciones frontales', 'G', 'a', 'shoulders', 'dumbbell', '13'),
  row('Pájaros con mancuernas', 'GF', 'a', 'shoulders back', 'dumbbell', '13'),
  row('Press de hombro en máquina', 'G', 'sa', 'shoulders triceps', 'machines', '12'),
  row('Flexiones en pica', 'KFC', 'sam', 'shoulders triceps', null, '12', '10', 30),
  row('Flexiones en pica con pies elevados', 'KC', 'sa', 'shoulders triceps', 'box', '23'),
  row('Handstand push-ups', 'CK', 'ksm', 'shoulders triceps', null, '33', '8', 35),
  row('Toques de hombro en plancha', 'FKCH', 'wmc', 'shoulders core', null, '13', '20', 30),
  row('Wall walks', 'CK', 'km', 'shoulders core', null, '23', '4', 40),
  row('Pino contra la pared', 'CK', 'k', 'shoulders core', null, '12', '30s', 40),
  row('Pino libre', 'KC', 'k', 'shoulders core', null, '33', '20s', 30),
  row('Caminar haciendo el pino', 'CK', 'k', 'shoulders core', null, '33', '10m', 40),

  // --- Espalda y bíceps
  row('Remo con barra', 'CFGH', 'sa', 'back biceps', 'barbell', '13'),
  row('Remo con mancuerna a una mano', 'CFGH', 'sa', 'back biceps', 'dumbbell', '13'),
  row('Remo renegado', 'FHC', 'am', 'back core', 'dumbbell', '23', '10', 40, ['2x7,5/2x5', '2x15/2x10', '2x22,5/2x15']),
  row('Remo con kettlebell', 'FH', 'sam', 'back biceps', 'kettlebell', '13', '16', 40, ['16/12', '20/16', '24/20']),
  row('Remo gironda', 'G', 'sa', 'back biceps', 'machines', '13'),
  row('Jalón al pecho', 'G', 'sa', 'back biceps', 'machines', '12'),
  row('Face pull', 'GF', 'a', 'back shoulders', 'machines', '13'),
  row('Dominadas', 'CFKG', 'sam', 'back biceps', 'rig', '23', '8', 30),
  row('Dominadas supinas', 'KGC', 'sa', 'biceps back', 'rig', '23'),
  row('Dominadas con lastre', 'CKG', 's', 'back biceps', 'rig', '33'),
  row('Dominadas con goma', 'CFKG', 'sam', 'back biceps', 'rig', '11', '8', 30),
  row('Dominadas negativas', 'KF', 'ksa', 'back biceps', 'rig', '12', '5'),
  row('Dominadas pecho a barra', 'CK', 'km', 'back biceps', 'rig', '33', '8', 30),
  row('Remo en anillas', 'CFKH', 'sam', 'back biceps', 'rig', '13', '12', 35),
  row('Muscle-ups', 'CK', 'km', 'back chest', 'rig', '33', '4', 35),
  row('Transición de muscle-up con goma', 'CK', 'k', 'back chest', 'rig', '23', '5'),
  row('Front lever agrupado', 'K', 'k', 'back core', 'rig', '23', '12s', 20),
  row('Trepa de cuerda', 'C', 'km', 'back biceps', 'rig', '33', '2', 40),
  row('Escapulares colgado', 'CKFG', 'wk', 'back', 'rig', '12', '8'),
  row('Superman', 'FKGCH', 'wam', 'back posterior', null, '13', '15', 30),
  row('Remo con toalla en el suelo', 'KF', 'sam', 'back biceps', null, '13', '12', 35),
  row('Curl con toalla isométrico', 'KG', 'a', 'biceps', null, '13', '30s', 35),
  row('Curl con barra', 'G', 'a', 'biceps', 'barbell', '13'),
  row('Curl alterno con mancuernas', 'GF', 'a', 'biceps', 'dumbbell', '13'),
  row('Curl martillo', 'GF', 'a', 'biceps', 'dumbbell', '13'),
  row('Curl en polea', 'G', 'a', 'biceps', 'machines', '13'),
  row('Arrastre de trineo con cuerda', 'HF', 'sm', 'back posterior', 'sled', '13', '25m', 45, ['78/53', '103/78', '153/103']),
  row('Sumo deadlift high pull', 'CF', 'm', 'back shoulders', 'kettlebell', '13', '12', 35, ['16/12', '24/16', '32/24']),

  // --- Cuerpo entero y cardio
  row('Carrera', 'CHFKG', 'm', 'cardio', null, '13', '200m', 65),
  row('Remo ergómetro', 'HCFG', 'm', 'cardio back', 'cardio', '13', '12cal', 45),
  row('SkiErg', 'HCF', 'm', 'cardio back', 'cardio', '13', '12cal', 45),
  row('Bici de aire', 'CHFG', 'm', 'cardio', 'cardio', '13', '12cal', 45),
  row('Cinta con inclinación', 'G', 'm', 'cardio posterior', 'cardio', '13', '200m', 80),
  row('Saltos dobles a la comba', 'C', 'km', 'cardio', 'cardio', '23', '40', 35),
  row('Saltos a la comba', 'CFKHG', 'wm', 'cardio', 'cardio', '12', '60', 40),
  row('Burpees', 'CFKH', 'm', 'cardio chest', null, '13', '10', 40),
  row('Burpees con salto de longitud', 'HC', 'm', 'cardio chest quads', null, '13', '20m', 55),
  row('Burpees con salto al cajón', 'CF', 'm', 'cardio quads', 'box', '23', '8', 40),
  row('Escaladores', 'FKHC', 'wm', 'cardio core', null, '13', '30', 30),
  row('Jumping jacks', 'FKGHC', 'wm', 'cardio', null, '12', '30', 30),
  row('Skipping', 'FHKGC', 'wm', 'cardio quads', null, '13', '30s', 30),
  row('Paseo del granjero', 'HFCG', 'sam', 'core back', 'kettlebell', '13', '50m', 40, ['2x16/2x12', '2x24/2x16', '2x32/2x24']),
  row('Paseo del granjero con mancuernas', 'HFG', 'am', 'core back', 'dumbbell', '13', '50m', 40, ['2x15/2x10', '2x22,5/2x15', '2x30/2x22,5']),
  row('Levantada turca', 'FC', 'ks', 'core shoulders', 'kettlebell', '23', '3'),
  row('Slam ball', 'FCH', 'm', 'core back', 'ball', '13', '12', 30, ['9/6', '14/9', '20/14']),

  // --- Core
  row('Plancha', 'FKGHC', 'wcm', 'core', null, '12', '40s', 45),
  row('Plancha lateral, por lado', 'FKGHC', 'c', 'core', null, '13', '30s', 60),
  row('Hollow hold', 'CK', 'ck', 'core', null, '13', '30s', 35),
  row('Hollow rocks', 'CK', 'cm', 'core', null, '23', '15', 30),
  row('Dead bug', 'FGH', 'wc', 'core', null, '12', '12'),
  row('Bird dog', 'FGH', 'wc', 'core', null, '12', '12'),
  row('Sit-ups', 'CFH', 'cm', 'core', null, '13', '20', 40),
  row('V-ups', 'CK', 'cm', 'core', null, '23', '15', 35),
  row('Giros rusos', 'FGK', 'cm', 'core', null, '13', '20', 30),
  row('Elevación de piernas tumbado', 'FKG', 'c', 'core', null, '12', '12'),
  row('Toes to bar', 'CK', 'cmk', 'core back', 'rig', '23', '10', 30),
  row('Rodillas al pecho colgado', 'CFK', 'cm', 'core back', 'rig', '12', '10', 30),
  row('L-sit', 'KC', 'ck', 'core quads', null, '23', '15s', 20),
  row('Dragon flag', 'K', 'ck', 'core', null, '33', '5'),
  row('Press Pallof', 'GF', 'c', 'core', 'machines', '13', '12'),
  row('Crunch en polea', 'G', 'c', 'core', 'machines', '13', '15'),

  // --- Movilidad y activación
  row('Gusano con flexión', 'CFHKG', 'w', 'chest shoulders posterior', null, '13', '6'),
  row('Círculos de brazos', 'CFHKG', 'w', 'shoulders', null, '12', '15'),
  row('Pase de hombros con pica o goma', 'CFKG', 'w', 'shoulders chest back', null, '13', '10'),
  row('Movilidad torácica en cuadrupedia', 'CFHKG', 'w', 'back shoulders', null, '13', '10'),
  row('Zancada con rotación de tronco', 'CFHKG', 'w', 'posterior quads back', null, '13', '6'),
  row('Sentadilla profunda mantenida', 'CFHKG', 'w', 'quads posterior', null, '13', '30s'),
  row('Balanceos de pierna', 'CHFKG', 'w', 'posterior quads', null, '13', '12'),
  row('Movilidad de muñeca', 'KC', 'w', 'biceps triceps shoulders', null, '13', '30s'),
  row('Gato-vaca', 'CFHKGPB', 'wt', 'core back', null, '13', '10'),

  // --- Estiramientos
  row('Estiramiento de cuádriceps', 'CFHKGPBR', 't', 'quads cardio', null, '13', '40s'),
  row('Estiramiento de flexor de cadera', 'CFHKGPBR', 't', 'quads posterior', null, '13', '40s'),
  row('Estiramiento de isquios', 'CFHKGPBR', 't', 'posterior cardio', null, '13', '40s'),
  row('Postura de la paloma', 'CFHKGPBR', 't', 'posterior', null, '13', '40s'),
  row('Estiramiento de gemelo', 'CFHKGBR', 't', 'cardio posterior', null, '13', '40s'),
  row('Estiramiento de pecho en la pared', 'CFHKGPBR', 't', 'chest shoulders biceps', null, '13', '40s'),
  row('Estiramiento de hombro cruzado', 'CFHKGPBR', 't', 'shoulders', null, '13', '40s'),
  row('Estiramiento de tríceps', 'CFHKGB', 't', 'triceps back', null, '13', '40s'),
  row('Postura del niño', 'CFHKGPBRY', 't', 'back shoulders', null, '13', '60s'),
  row('Cobra', 'CFHKGPB', 't', 'core', null, '13', '40s'),
  row('Torsión tumbado', 'CFHKGPBRY', 't', 'core back', null, '13', '40s'),

  // --- Barre y pilates: calentamiento
  studio('Respiración lateral costal', 'P', 'w', 'core', '13', '8'),
  studio('Inclinación pélvica', 'PB', 'w', 'core', '12', '10'),
  studio('Puente articulado', 'PB', 'w', 'posterior core', '13', '8'),
  studio('Rodar hacia abajo de pie', 'PBR', 'w', 'back posterior', '13', '5'),
  studio('Círculos de brazos tumbado', 'P', 'w', 'shoulders', '13', '8'),
  studio('Rotación de tronco sentado', 'P', 'w', 'core back', '13', '10'),
  studio('Inclinación lateral de pie', 'BP', 'w', 'core back', '13', '8', 'por lado'),
  studio('Marcha en el sitio moviendo los brazos', 'B', 'w', 'cardio shoulders', '13', '60s'),
  studio('Pliés suaves en segunda posición', 'B', 'w', 'quads', '13', '12'),
  studio('Elevaciones de rodilla en la barra', 'B', 'w', 'quads core', '13', '20'),
  studio('Balanceo de pierna en la barra', 'B', 'w', 'posterior quads', '13', '10', 'por lado'),
  studio('Trabajo de pies con los talones', 'R', 'w', 'posterior quads', '13', '10', 'carga media-alta'),
  studio('Trabajo de pies con las puntas en V', 'R', 'w', 'quads', '13', '10', 'carga media-alta'),
  studio('Trabajo de pies en paralelo', 'R', 'w', 'quads posterior', '13', '10', 'carga media-alta'),
  studio('Trabajo de pies en segunda posición', 'R', 'w', 'quads posterior', '13', '10', 'carga media-alta'),
  studio('Correr en el sitio en el reformer', 'R', 'w', 'quads cardio', '13', '30', 'carga media-alta'),

  // --- Barre y pilates: brazos y espalda
  studio('Natación (swimming)', 'PB', 'b', 'back posterior', '13', '40s'),
  studio('Cisne (swan)', 'P', 'b', 'back', '23', '8'),
  studio('Preparación del cisne', 'P', 'b', 'back', '12', '10'),
  studio('Dardo (dart)', 'P', 'b', 'back', '13', '10'),
  studio('Apertura en T boca abajo', 'PB', 'b', 'back shoulders', '13', '12'),
  studio('Flexiones de pilates', 'P', 'b', 'chest triceps', '23', '8'),
  studio('Flexiones con las rodillas apoyadas', 'PB', 'b', 'chest triceps', '12', '10'),
  studio('Fondos de tríceps sentado', 'PB', 'b', 'triceps', '13', '12'),
  studio('Plancha inversa', 'P', 'b', 'shoulders posterior', '23', '25s'),
  studio('Apretar el aro delante del pecho', 'P', 'b', 'chest', '13', '16', '', 'ring'),
  studio('Apretar el aro por encima de la cabeza', 'P', 'b', 'shoulders', '13', '12', '', 'ring'),
  studio('Remo sentado con banda', 'PB', 'b', 'back biceps', '13', '14', '', 'band'),
  studio('Bíceps con banda', 'PB', 'b', 'biceps', '13', '16', '', 'band'),
  studio('Apertura de brazos con banda', 'PB', 'b', 'shoulders back', '13', '14', '', 'band'),
  studio('Bíceps con pesas ligeras', 'B', 'b', 'biceps', '13', '16', 'y 20 pulsos', 'light'),
  studio('Elevaciones laterales con pesas ligeras', 'B', 'b', 'shoulders', '13', '14', 'y 10 pulsos', 'light'),
  studio('Press de hombro con pesas ligeras', 'B', 'b', 'shoulders triceps', '13', '16', '', 'light'),
  studio('Patada de tríceps con pesas ligeras', 'B', 'b', 'triceps', '13', '16', 'y 20 pulsos', 'light'),
  studio('Remo inclinado con pesas ligeras', 'B', 'b', 'back biceps', '13', '16', '', 'light'),
  studio('Rotación externa con pesas ligeras', 'B', 'b', 'shoulders back', '13', '14', '', 'light'),
  studio('Flexiones en la barra', 'B', 'b', 'chest triceps', '13', '12'),
  studio('Pulsos con los brazos en cruz', 'B', 'b', 'shoulders', '13', '40s'),
  studio('Flexiones de tríceps en la barra', 'B', 'b', 'triceps chest', '23', '10'),
  studio('Brazos con correas, tumbado', 'R', 'b', 'back', '13', '10', 'carga ligera'),
  studio('Círculos de brazos con correas', 'R', 'b', 'shoulders back', '13', '8', 'carga ligera'),
  studio('Tríceps con correas, tumbado', 'R', 'b', 'triceps', '13', '10', 'carga ligera'),
  studio('Remo sentado con correas', 'R', 'b', 'back biceps', '13', '10', 'carga ligera'),
  studio('Bíceps sentado con correas', 'R', 'b', 'biceps', '13', '10', 'carga ligera'),
  studio('Abrazar el árbol (hug a tree)', 'R', 'b', 'chest shoulders', '13', '10', 'carga ligera'),
  studio('Saludo (salute)', 'R', 'b', 'shoulders triceps', '23', '8', 'carga ligera'),
  studio('Tirar de las correas boca abajo', 'R', 'b', 'back', '23', '8', 'carga ligera'),
  studio('Press de pecho de rodillas', 'R', 'b', 'chest triceps', '23', '8', 'carga ligera'),

  // --- Barre y pilates: piernas
  studio('Patada frontal tumbado de lado (side kick)', 'P', 'l', 'posterior quads', '13', '12', 'por lado'),
  studio('Círculos con una pierna', 'P', 'l', 'quads core', '13', '8', 'por lado, en cada sentido'),
  studio('Elevación de la pierna de abajo', 'PB', 'l', 'quads', '13', '15', 'por lado'),
  studio('Bicicleta tumbado de lado', 'P', 'l', 'quads posterior', '23', '10', 'por lado'),
  studio('Sentadilla con los brazos al frente', 'PB', 'l', 'quads', '13', '15'),
  studio('Elevación de talones', 'P', 'l', 'quads', '13', '20'),
  studio('Equilibrio a una pierna con extensión', 'P', 'l', 'quads core', '23', '8', 'por lado'),
  studio('Cuadrupedia con las rodillas en el aire', 'P', 'l', 'quads core', '13', '30s'),
  studio('Apretar el aro entre los muslos', 'P', 'l', 'quads', '13', '20', '', 'ring'),
  studio('Prensa de pierna con banda', 'P', 'l', 'quads posterior', '13', '12', 'por lado', 'band'),
  studio('Plié en primera posición', 'B', 'l', 'quads', '13', '16', 'y 20 pulsos'),
  studio('Plié en segunda posición', 'B', 'l', 'quads posterior', '13', '16', 'y 20 pulsos'),
  studio('Plié con los talones elevados', 'B', 'l', 'quads', '23', '16', 'y 20 pulsos'),
  studio('Relevés en la barra', 'B', 'l', 'quads', '13', '20'),
  studio('Silla en la barra', 'B', 'l', 'quads', '13', '40s'),
  studio('Muslos en paralelo en la barra', 'B', 'l', 'quads', '13', '16', 'y 20 pulsos'),
  studio('Zancada atrás en la barra', 'B', 'l', 'quads posterior', '13', '12', 'por lado'),
  studio('Inclinación atrás de rodillas', 'B', 'l', 'quads', '23', '10'),
  studio('Battement al frente en la barra', 'B', 'l', 'quads core', '23', '12', 'por lado'),
  studio('Plié apretando la pelota entre los muslos', 'B', 'l', 'quads', '13', '16', 'y 20 pulsos', 'softball'),
  studio('Prensa a una pierna', 'R', 'l', 'quads', '13', '10', 'por lado, carga media'),
  studio('Ranas con los pies en las correas', 'R', 'l', 'quads posterior', '13', '10', 'carga media'),
  studio('Círculos con los pies en las correas', 'R', 'l', 'quads posterior', '13', '8', 'carga media'),
  studio('Zancada en el reformer (scooter)', 'R', 'l', 'quads posterior', '13', '12', 'por lado, carga media'),
  studio('Elevación de talones en la barra de pies', 'R', 'l', 'quads', '13', '15', 'carga media-alta'),
  studio('Sentadilla lateral en la plataforma', 'R', 'l', 'quads posterior', '12', '10', 'por lado, carga ligera'),
  studio('Patinador de pie', 'R', 'l', 'quads posterior', '23', '10', 'por lado, carga ligera'),
  studio('Aductores de pie en el carro', 'R', 'l', 'quads', '23', '10', 'por lado, carga ligera'),

  // --- Barre y pilates: glúteo
  studio('Puente de hombros', 'PB', 'g', 'posterior', '13', '12'),
  studio('Puente con una pierna elevada', 'P', 'g', 'posterior', '23', '8', 'por lado'),
  studio('Almeja', 'PB', 'g', 'posterior', '12', '15', 'por lado'),
  studio('Elevación de pierna tumbado de lado', 'PB', 'g', 'posterior quads', '13', '15', 'por lado'),
  studio('Patada de glúteo en cuadrupedia', 'PB', 'g', 'posterior', '13', '15', 'por lado'),
  studio('Hidrante', 'PB', 'g', 'posterior', '13', '12', 'por lado'),
  studio('Patada con una pierna boca abajo', 'P', 'g', 'posterior back', '13', '10', 'por lado'),
  studio('Patada con dos piernas boca abajo', 'P', 'g', 'posterior back', '23', '6', 'por lado'),
  studio('Elevación de piernas boca abajo', 'PB', 'g', 'posterior', '13', '15'),
  studio('Almeja con banda', 'PB', 'g', 'posterior', '13', '15', 'por lado', 'band'),
  studio('Puente apretando la pelota', 'PB', 'g', 'posterior', '13', '15', '', 'softball'),
  studio('Arabesque en la barra', 'B', 'g', 'posterior', '13', '16', 'por lado y 20 pulsos'),
  studio('Elevación lateral de pierna en la barra', 'B', 'g', 'posterior', '13', '16', 'por lado y 20 pulsos'),
  studio('Extensión de cadera inclinado en la barra', 'B', 'g', 'posterior', '13', '16', 'por lado'),
  studio('Attitude atrás en la barra', 'B', 'g', 'posterior', '23', '12', 'por lado y 20 pulsos'),
  studio('Rond de jambe en la barra', 'B', 'g', 'posterior quads', '23', '10', 'por lado'),
  studio('Glúteo con la pelota detrás de la rodilla', 'B', 'g', 'posterior', '13', '16', 'por lado', 'softball'),
  studio('Extensión atrás con banda en la barra', 'B', 'g', 'posterior', '13', '14', 'por lado', 'band'),
  studio('Puente en la barra de pies', 'R', 'g', 'posterior', '13', '10', 'carga media'),
  studio('Puente a una pierna en el reformer', 'R', 'g', 'posterior', '23', '8', 'por lado, carga media'),
  studio('Puente desplazando el carro', 'R', 'g', 'posterior', '23', '8', 'carga media'),
  studio('Patada de glúteo de rodillas en el reformer', 'R', 'g', 'posterior', '13', '12', 'por lado, carga ligera'),
  studio('Bajar y subir las piernas con correas', 'R', 'g', 'posterior', '13', '10', 'carga media'),
  studio('Apertura lateral con correa, tumbado de lado', 'R', 'g', 'posterior', '13', '12', 'por lado, carga ligera'),
  studio('Extensión de cadera de pie con correa', 'R', 'g', 'posterior', '13', '12', 'por lado, carga ligera'),

  // --- Barre y pilates: abdomen y centro
  studio('El cien (hundred)', 'P', 'c', 'core', '23', '60s'),
  studio('Roll up', 'P', 'c', 'core', '23', '8'),
  studio('Medio roll back', 'PB', 'c', 'core', '12', '10'),
  studio('Estiramiento de una pierna (single leg stretch)', 'PB', 'c', 'core', '13', '16'),
  studio('Estiramiento de dos piernas (double leg stretch)', 'P', 'c', 'core', '23', '10'),
  studio('Criss-cross', 'PB', 'c', 'core', '23', '16'),
  studio('Teaser', 'P', 'c', 'core', '33', '6'),
  studio('Preparación del teaser', 'P', 'c', 'core', '12', '8'),
  studio('Rodar como una pelota', 'P', 'c', 'core', '23', '8'),
  studio('Toques de puntas tumbado', 'PB', 'c', 'core', '12', '16'),
  studio('Elevación de cabeza y pecho', 'PB', 'c', 'core', '12', '12'),
  studio('Bajar y subir las piernas', 'PB', 'c', 'core', '23', '10'),
  studio('Plancha sobre los antebrazos', 'PB', 'c', 'core', '13', '40s'),
  studio('Plancha lateral con la rodilla apoyada', 'PB', 'c', 'core', '12', '25s', 'por lado'),
  studio('Curva en C sentado', 'B', 'c', 'core', '13', '30s'),
  studio('Pulsos de abdomen en curva en C', 'B', 'c', 'core', '13', '20'),
  studio('Elevación de pecho apretando el aro', 'P', 'c', 'core', '13', '12', '', 'ring'),
  studio('Abdomen con la pelota en la zona lumbar', 'BP', 'c', 'core', '13', '15', '', 'softball'),
  studio('Pasar la pelota de manos a pies', 'BP', 'c', 'core', '23', '10', '', 'softball'),
  studio('El cien en el reformer', 'R', 'c', 'core', '23', '60s', 'carga media'),
  studio('Coordinación (coordination)', 'R', 'c', 'core', '23', '8', 'carga media'),
  studio('Elevación de pecho con correas', 'R', 'c', 'core', '13', '10', 'carga ligera'),
  studio('Toques de puntas con los brazos en las correas', 'R', 'c', 'core', '12', '12', 'carga ligera'),
  studio('Rodillas al pecho sobre el carro (knee stretch)', 'R', 'c', 'core quads', '13', '12', 'carga media'),
  studio('Elefante', 'R', 'c', 'core posterior', '13', '10', 'carga media'),
  studio('Plancha de rodillas en el reformer', 'R', 'c', 'core', '12', '8', 'carga media'),
  studio('Plancha larga (long stretch)', 'R', 'c', 'core shoulders', '23', '8', 'carga media'),
  studio('Espalda redonda sobre el cajón (short box)', 'R', 'c', 'core', '13', '8'),
  studio('Giro sobre el cajón (short box)', 'R', 'c', 'core', '23', '8', 'por lado'),
  studio('Pica en el reformer', 'R', 'c', 'core', '33', '8', 'carga ligera'),

  // --- Barre y pilates: estiramientos
  studio('Sirena (mermaid)', 'PB', 't', 'core back', '13', '40s', 'por lado'),
  studio('Estiramiento de pierna en la barra', 'B', 't', 'posterior', '13', '40s', 'por lado'),
  studio('Sirena en el reformer', 'R', 't', 'core back', '13', '40s', 'por lado, carga ligera'),
  studio('Estiramiento de flexor de cadera en el reformer', 'R', 't', 'quads posterior', '13', '40s', 'por lado, carga ligera'),
  studio('Estiramiento de isquios con correa', 'R', 't', 'posterior', '13', '40s', 'por lado'),

  // --- Yoga: respiración y calentamiento
  yoga('Respiración completa sentado', 'w', 'core', '13', 10),
  yoga('Gato y vaca (marjaryasana)', 'w', 'back core', '13', 8),
  yoga('Círculos de hombros y cuello sentado', 'w', 'shoulders', '13', 6),
  yoga('Inclinación lateral sentado', 'w', 'core back', '13', 4, 'por lado'),
  yoga('Enhebrar la aguja', 'w', 'shoulders back', '13', 5, 'por lado'),
  yoga('Rodillas al pecho con balanceo', 'w', 'back posterior', '13', 8),
  yoga('Perro boca abajo pedaleando con los pies', 'w', 'posterior shoulders', '13', 8),
  yoga('Esfinge', 'w', 'back', '13', 6),
  yoga('Flexión de pie con las rodillas dobladas', 'w', 'posterior back', '13', 6),

  // --- Yoga: saludos al sol
  flow('Medio saludo al sol', 'posterior back', '12', 5, 25),
  flow('Saludo al sol A (surya namaskar A)', 'shoulders posterior chest', '13', 4, 60),
  flow('Saludo al sol B (surya namaskar B)', 'quads shoulders chest', '23', 3, 95),
  flow('Saludo a la luna (chandra namaskar)', 'quads posterior', '13', 3, 95),
  flow('De perro boca abajo a zancada, con cada pierna', 'quads shoulders', '13', 4, 40),
  flow('De plancha a la postura del niño', 'core shoulders', '12', 6, 15),
  flow('Vinyasa: plancha, chaturanga, perro boca arriba y perro boca abajo', 'chest shoulders triceps', '23', 4, 25),

  // --- Yoga: posturas de pie
  yoga('Guerrero I (virabhadrasana I)', 'p', 'quads shoulders', '13', 5, 'por lado'),
  yoga('Guerrero II (virabhadrasana II)', 'p', 'quads shoulders', '13', 5, 'por lado'),
  yoga('Guerrero invertido', 'p', 'quads core', '13', 4, 'por lado'),
  yoga('Triángulo (trikonasana)', 'p', 'posterior core', '23', 5, 'por lado'),
  yoga('Triángulo con la mano en el bloque', 'p', 'posterior core', '12', 5, 'por lado', 'brick'),
  yoga('Ángulo lateral (parsvakonasana)', 'p', 'quads core', '13', 5, 'por lado'),
  yoga('Silla (utkatasana)', 'p', 'quads back', '13', 5),
  yoga('Silla con torsión', 'p', 'quads core', '23', 4, 'por lado'),
  yoga('Diosa (utkata konasana)', 'p', 'quads posterior', '13', 6),
  yoga('Zancada alta con los brazos arriba', 'p', 'quads core', '13', 5, 'por lado'),
  yoga('Zancada baja (anjaneyasana)', 'p', 'quads posterior', '13', 5, 'por lado'),
  yoga('Pirámide (parsvottanasana)', 'p', 'posterior', '23', 5, 'por lado'),
  yoga('Flexión con las piernas abiertas (prasarita padottanasana)', 'p', 'posterior', '13', 6),
  yoga('Triángulo con torsión (parivrtta trikonasana)', 'p', 'posterior core', '33', 4, 'por lado'),

  // --- Yoga: equilibrios
  yoga('Montaña de puntillas (tadasana)', 'q', 'quads core', '12', 5),
  yoga('Rodilla al pecho de pie', 'q', 'quads core', '12', 4, 'por lado'),
  yoga('Mesa con brazo y pierna contrarios', 'q', 'core back', '12', 4, 'por lado'),
  yoga('Árbol (vrksasana)', 'q', 'quads core', '13', 5, 'por lado'),
  yoga('Media luna con la mano en el bloque', 'q', 'posterior core', '12', 4, 'por lado', 'brick'),
  yoga('Águila (garudasana)', 'q', 'quads shoulders', '23', 5, 'por lado'),
  yoga('Guerrero III (virabhadrasana III)', 'q', 'posterior core', '23', 4, 'por lado'),
  yoga('Media luna (ardha chandrasana)', 'q', 'posterior core', '23', 4, 'por lado'),
  yoga('Bailarín (natarajasana)', 'q', 'back quads', '23', 4, 'por lado'),
  yoga('Mano al pie extendida (utthita hasta padangusthasana)', 'q', 'posterior quads', '33', 4, 'por lado'),
  yoga('Cuervo (bakasana)', 'q', 'shoulders core', '33', 4),

  // --- Yoga: abdomen
  yoga('Medio barco', 'c', 'core', '12', 5),
  yoga('Barco (navasana)', 'c', 'core', '23', 5),
  yoga('Plancha con los brazos estirados (phalakasana)', 'c', 'core shoulders', '13', 5),
  yoga('Plancha de delfín, sobre los antebrazos', 'c', 'core shoulders', '23', 5),
  yoga('Plancha lateral con una rodilla en el suelo', 'c', 'core shoulders', '12', 4, 'por lado'),
  yoga('Plancha lateral (vasisthasana)', 'c', 'core shoulders', '23', 4, 'por lado'),
  yoga('De perro boca abajo, rodilla al pecho', 'c', 'core shoulders', '13', 4, 'por lado'),

  // --- Yoga: suelo, con extensiones, torsiones y apertura de cadera
  yoga('Cobra (bhujangasana)', 'u', 'back', '13', 5),
  yoga('Perro boca arriba (urdhva mukha svanasana)', 'u', 'back shoulders', '23', 5),
  yoga('Langosta (salabhasana)', 'u', 'back posterior', '13', 5),
  yoga('Arco (dhanurasana)', 'u', 'back posterior', '23', 5),
  yoga('Camello (ustrasana)', 'u', 'back quads', '23', 5),
  yoga('Rueda (urdhva dhanurasana)', 'u', 'back shoulders', '33', 5),
  yoga('Puente (setu bandhasana)', 'u', 'posterior back', '13', 6),
  yoga('Puente apoyado en el bloque', 'u', 'posterior back', '13', 8, '', 'brick'),
  yoga('Paloma (eka pada rajakapotasana)', 'u', 'posterior', '13', 8, 'por lado'),
  yoga('Lagarto (utthan pristhasana)', 'u', 'posterior quads', '23', 6, 'por lado'),
  yoga('Mariposa (baddha konasana)', 'u', 'posterior', '13', 8),
  yoga('Guirnalda (malasana)', 'u', 'posterior quads', '13', 6),
  yoga('Pinza sentado (paschimottanasana)', 'u', 'posterior back', '23', 8),
  yoga('Pinza sentado con cinturón', 'u', 'posterior back', '12', 8, '', 'strap'),
  yoga('Cabeza a la rodilla (janu sirsasana)', 'u', 'posterior back', '13', 6, 'por lado'),
  yoga('Torsión sentado (ardha matsyendrasana)', 'u', 'core back', '13', 5, 'por lado'),
  yoga('Cara de vaca (gomukhasana)', 'u', 'shoulders posterior', '23', 6, 'por lado'),

  // --- Yoga: relajación final
  yoga('Bebé feliz (ananda balasana)', 't', 'posterior back', '13', 8),
  yoga('Mariposa tumbado (supta baddha konasana)', 't', 'posterior', '13', 10),
  yoga('Rodillas abrazadas al pecho', 't', 'back', '13', 8),
  yoga('Piernas en la pared (viparita karani)', 't', 'posterior', '13', 12),
  yoga(SAVASANA, 't', 'core', '13', 20),
];
