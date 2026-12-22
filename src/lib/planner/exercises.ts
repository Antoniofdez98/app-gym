/** Catálogo de ejercicios del generador de plannings. */

export type Modality = 'crossfit' | 'hyrox' | 'functional' | 'gym' | 'calisthenics';
export type Muscle = 'quads' | 'posterior' | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'core' | 'cardio';
export type Gear = 'barbell' | 'dumbbell' | 'kettlebell' | 'rig' | 'box' | 'cardio' | 'machines' | 'sled' | 'ball';
export type BlockKind = 'warmup' | 'skill' | 'strength' | 'accessory' | 'wod' | 'core' | 'cooldown';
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
  unit: '' | 'm' | 'cal' | 's';
  /** Lo que se tarda en hacerlo, para calcular las rondas. */
  seconds: number;
  /** Peso del WOD en kg, hombre/mujer, para cada nivel. */
  loads?: [string, string, string];
};

const MODALITIES: Record<string, Modality> = {
  C: 'crossfit', H: 'hyrox', F: 'functional', G: 'gym', K: 'calisthenics',
};
const BLOCKS: Record<string, BlockKind> = {
  w: 'warmup', k: 'skill', s: 'strength', a: 'accessory', m: 'wod', c: 'core', t: 'cooldown',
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

// Modalidades: C crossfit, H hyrox, F funcional, G gimnasio, K calistenia.
// Bloques: w calentamiento, k técnica, s fuerza, a accesorios, m WOD, c core, t vuelta a la calma.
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
  row('Gato-vaca', 'CFHKG', 'wt', 'core back', null, '13', '10'),

  // --- Estiramientos
  row('Estiramiento de cuádriceps', 'CFHKG', 't', 'quads cardio', null, '13', '40s'),
  row('Estiramiento de flexor de cadera', 'CFHKG', 't', 'quads posterior', null, '13', '40s'),
  row('Estiramiento de isquios', 'CFHKG', 't', 'posterior cardio', null, '13', '40s'),
  row('Postura de la paloma', 'CFHKG', 't', 'posterior', null, '13', '40s'),
  row('Estiramiento de gemelo', 'CFHKG', 't', 'cardio posterior', null, '13', '40s'),
  row('Estiramiento de pecho en la pared', 'CFHKG', 't', 'chest shoulders biceps', null, '13', '40s'),
  row('Estiramiento de hombro cruzado', 'CFHKG', 't', 'shoulders', null, '13', '40s'),
  row('Estiramiento de tríceps', 'CFHKG', 't', 'triceps back', null, '13', '40s'),
  row('Postura del niño', 'CFHKG', 't', 'back shoulders', null, '13', '60s'),
  row('Cobra', 'CFHKG', 't', 'core', null, '13', '40s'),
  row('Torsión tumbado', 'CFHKG', 't', 'core back', null, '13', '40s'),
];
