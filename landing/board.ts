import { focusText, generatePlan, modalityLabel, presets, type PlanOptions } from '../src/lib/planner/generate.ts';
import type { Modality } from '../src/lib/planner/exercises.ts';

/** La pizarra de la portada. La usan la compilación, para la primera, y la página, para las demás. */
export function boardHtml(modality: Modality, minutes: number, seed: number): string {
  const options: PlanOptions = { ...presets[modality], modality, minutes, format: 'any', focus: ['full'], days: 1, level: 2 };
  const [session] = generatePlan(options, seed);
  return `<h2>${modalityLabel[modality]}: ${focusText(session.focus).toLowerCase()}</h2>${session.blocks.map((block) => `
<section><h3>${block.title} (${block.minutes} min)</h3><p>${block.detail}</p>
<ul>${block.items.map((item) => `<li>${item.name}${item.dose && `: ${keep(item.dose)}`}</li>`).join('')}</ul></section>`).join('')}`;
}

/** Para que la cifra y su unidad no se separen al cambiar de línea. */
const keep = (dose: string) => dose.replace(/(\d) (s|m|kg|reps|%)(?=\W|$)/g, '$1\u00a0$2').replace('tu RM', 'tu\u00a0RM');

export const modalities = Object.entries(modalityLabel) as [Modality, string][];
