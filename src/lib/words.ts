import { useGym } from './auth';
import type { Modality } from './planner/exercises';
import { modalitiesOf } from './planner/generate';

/** Tipo de centro. Cambia los nombres y lo que se propone, no lo que se puede hacer. */
export type GymKind = 'box' | 'gym' | 'studio';

export const kindLabel: Record<GymKind, string> = {
  box: 'Box', gym: 'Gimnasio', studio: 'Estudio de barre, pilates o yoga',
};

type Words = {
  /** «del box», «en el estudio»: los tres son masculinos. */
  place: string;
  /** La pestaña y el entrenamiento publicado. */
  workout: string;
  new: string;
  /** Lo que dice el botón «Añadir» a quien no lo ve: empieza por lo que pone. */
  add: string;
  edit: string;
  gone: string;
  published: string;
  remove: string;
  /** Con resultados, ranking y marcas. */
  scored: boolean;
  member: string;
  /** Actividades ya hechas. Pocas: para lo demás está «Otra». */
  activities: string[];
  /** Los entrenamientos que se ofrecen primero en Planning. */
  modalities: Modality[];
};

const wod = {
  workout: 'WOD', new: 'Nuevo WOD', add: 'Añadir WOD', edit: 'Editar WOD', gone: 'Este WOD ya no existe.', published: 'WOD publicado', remove: '¿Borrar este WOD?',
};
const words: Record<GymKind, Words> = {
  box: {
    ...wod, place: 'box', scored: true, member: 'Atleta',
    activities: ['WOD', 'Halterofilia', 'Gimnásticos', 'Hyrox', 'Open Box'],
    modalities: modalitiesOf.box,
  },
  gym: {
    place: 'gimnasio', scored: true, member: 'Socio/a',
    workout: 'Entreno', new: 'Nuevo entreno', add: 'Añadir entreno', edit: 'Editar entreno', gone: 'Este entreno ya no existe.', published: 'Entreno publicado', remove: '¿Borrar este entreno?',
    activities: ['Funcional', 'Hyrox', 'Parte superior', 'Parte inferior', 'Open Gym'],
    modalities: modalitiesOf.gym,
  },
  studio: {
    place: 'estudio', scored: false, member: 'Socio/a',
    workout: 'Sesión', new: 'Nueva sesión', add: 'Añadir sesión', edit: 'Editar sesión', gone: 'Esta sesión ya no existe.', published: 'Sesión publicada', remove: '¿Borrar esta sesión?',
    activities: ['Barre', 'Pilates suelo', 'Pilates reformer', 'Yoga', 'Estiramientos'],
    modalities: modalitiesOf.studio,
  },
};

export const wordsFor = (kind: string): Words => words[kind as GymKind] ?? words.box;
/** Las palabras del centro en uso. */
export const useWords = () => wordsFor(useGym().kind);
