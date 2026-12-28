import assert from 'node:assert/strict';
import { test } from 'node:test';

import { exercises, type Gear, type Level, type Modality } from './exercises.ts';
import {
  blockOrder, blocksFor, focusesFor, focusLabel, focusMuscles, gearLabel, generatePlan, modalityLabel, presets, rerollBlock, sessionMinutes,
  studioModalities, swapItem, toWod, type Focus, type PlanOptions, type PlanSession, type WodFormat,
} from './generate.ts';

const modalities = Object.keys(modalityLabel) as Modality[];
/** Las que llevan WOD y fuerza; barre, pilates y yoga tienen sus propias pruebas. */
const training = modalities.filter((m) => !studioModalities.includes(m));
const focuses = Object.keys(focusLabel) as Focus[];
const levels: Level[] = [1, 2, 3];
const allGear = Object.keys(gearLabel) as Gear[];
const byName = new Map(exercises.map((e) => [e.name, e]));

const base: PlanOptions = {
  modality: 'crossfit', blocks: presets.crossfit.blocks, format: 'any', focus: ['full'], days: 1, minutes: 60, level: 2, gear: allGear,
};
const names = (session: PlanSession) => session.blocks.flatMap((b) => b.items.map((i) => i.name));

test('el catálogo no repite nombres', () => {
  assert.equal(byName.size, exercises.length);
});

test('cualquier combinación da una sesión completa, a la medida y sin repetir ejercicios', () => {
  let seed = 0;
  for (const modality of modalities) for (const focus of focuses) for (const level of levels) {
    for (const gear of [[], presets[modality].gear, allGear]) for (const minutes of [30, 60, 90]) {
      for (const blocks of [presets[modality].blocks, blocksFor(modality)]) {
        const options: PlanOptions = { ...base, modality, focus: [focus], level, gear, minutes, blocks };
        const [session] = generatePlan(options, ++seed);
        const label = JSON.stringify(options);
        assert.deepEqual(session.blocks.map((b) => b.kind), blockOrder.filter((k) => blocks.includes(k)), label);
        const all = names(session);
        assert.equal(new Set(all).size, all.length, label);
        assert.ok(session.blocks.every((b) => b.items.length > 0), label);
        assert.ok(sessionMinutes(session) <= minutes + (!studioModalities.includes(modality) && blocks !== presets[modality].blocks && minutes === 30 ? 5 : 0), `${sessionMinutes(session)} ${label}`);
        for (const name of all) {
          const e = byName.get(name)!;
          assert.ok(!e.gear || gear.includes(e.gear), `${name} ${label}`);
          assert.ok(e.minLevel <= level && e.maxLevel >= level, `${name} ${label}`);
        }
        const wod = toWod(options, session);
        assert.ok(wod.description.length < 4000 && wod.title.length <= 80);
        assert.ok(!/undefined|NaN/.test(wod.description), wod.description);
      }
    }
  }
});

test('la fuerza trabaja lo que se pide si hay material', () => {
  for (const modality of training) for (const focus of focuses.filter((f) => f !== 'cardio')) for (const level of levels) {
    for (let seed = 0; seed < 10; seed++) {
      const [session] = generatePlan({ ...base, modality, focus: [focus], level }, seed);
      for (const { name } of session.blocks.find((b) => b.kind === 'strength')!.items) {
        assert.ok(byName.get(name)!.muscles.some((m) => focusMuscles[focus].includes(m)), `${modality} ${focus} ${level}: ${name}`);
      }
    }
  }
});

test('los formatos del WOD cuadran con el reloj y con la forma de puntuar', () => {
  const scores: Record<Exclude<WodFormat, 'any'>, string> = { amrap: 'rounds_reps', forTime: 'time', emom: 'none', intervals: 'reps' };
  for (const [format, score] of Object.entries(scores) as [keyof typeof scores, string][]) {
    for (const modality of training) for (let minutes = 30; minutes <= 90; minutes += 5) {
      const options: PlanOptions = { ...base, modality, format, minutes };
      const [session] = generatePlan(options, minutes);
      const wod = session.blocks.find((b) => b.kind === 'wod')!;
      assert.equal(wod.format, format);
      assert.equal(toWod(options, session).score_type, score);
      if (format === 'emom') assert.equal(wod.minutes % wod.items.length, 0);
      if (modality === 'hyrox' && (format === 'forTime' || format === 'amrap')) assert.equal(wod.items[0].name, 'Carrera');
    }
  }
  const strength: PlanOptions = { ...base, blocks: ['strength'] };
  assert.equal(toWod(strength, generatePlan(strength, 1)[0]).score_type, 'none');
});

test('varios días: el enfoque rota y la fuerza cambia', () => {
  const plan = generatePlan({ ...base, modality: 'gym', blocks: presets.gym.blocks, focus: ['upper', 'lower'], days: 6 }, 7);
  assert.deepEqual(plan.map((s) => s.focus[0]), ['upper', 'lower', 'upper', 'lower', 'upper', 'lower']);
  const main = plan.map((s) => s.blocks.find((b) => b.kind === 'strength')!.items[0].name);
  assert.equal(new Set(main).size, 6);
  assert.deepEqual(
    generatePlan({ ...base, focus: ['chest', 'back', 'arms'], days: 2 }, 7).map((s) => s.focus), [['chest', 'arms'], ['back']]);
});

test('la misma semilla da lo mismo y otra da algo distinto', () => {
  assert.deepEqual(generatePlan(base, 5), generatePlan(base, 5));
  assert.notDeepEqual(generatePlan(base, 5), generatePlan(base, 6));
});

test('cambiar un ejercicio o un bloque no toca el resto', () => {
  for (const modality of modalities) for (let seed = 0; seed < 20; seed++) {
    const options: PlanOptions = { ...base, modality, days: 2, blocks: blocksFor(modality) };
    const plan = generatePlan(options, seed);
    plan[0].blocks.forEach((block, b) => {
      const swapped = swapItem(options, plan, 0, b, 0, seed);
      assert.notEqual(swapped[0].blocks[b].items[0].name, block.items[0].name);
      assert.deepEqual(swapped[0].blocks[b].items.slice(1), block.items.slice(1));
      assert.equal(new Set(names(swapped[0])).size, names(swapped[0]).length);
      const rerolled = rerollBlock(options, plan, 0, b, seed);
      assert.equal(new Set(names(rerolled[0])).size, names(rerolled[0]).length);
      for (const next of [swapped, rerolled]) {
        assert.deepEqual(next[0].blocks.filter((_, i) => i !== b), plan[0].blocks.filter((_, i) => i !== b));
        assert.equal(next[1], plan[1]);
      }
    });
  }
});

test('barre, pilates y yoga llevan solo sus ejercicios, y los demás ninguno de los suyos', () => {
  for (const modality of modalities) for (const level of levels) for (let seed = 0; seed < 30; seed++) {
    const [session] = generatePlan({ ...base, ...presets[modality], modality, level, gear: allGear }, seed);
    for (const name of names(session)) {
      const own = byName.get(name)!.modalities;
      assert.ok(studioModalities.includes(modality) ? own.includes(modality) : own.some((m) => training.includes(m)), `${modality}: ${name}`);
    }
  }
});

test('«WOD» solo se dice en CrossFit', () => {
  for (const modality of ['crossfit', 'hyrox', 'functional', 'calisthenics'] as const) {
    const options = { ...presets[modality], modality, format: 'amrap' as const, focus: ['full' as const], days: 1, minutes: 60, level: 2 as const };
    const title = generatePlan(options, 1)[0].blocks.find((block) => block.kind === 'wod')?.title;
    assert.equal(title, modality === 'crossfit' ? 'WOD · AMRAP' : 'Parte principal · AMRAP');
  }
});

test('en barre, pilates y yoga no hay WOD ni puntuación, y el enfoque se lleva más tiempo', () => {
  for (const modality of studioModalities) {
    const main: Partial<Record<Focus, string>> = modality === 'yoga'
      ? { upper: 'flow', lower: 'standing', back: 'floor', core: 'core' } : { upper: 'arms', posterior: 'glutes', core: 'core' };
    const options: PlanOptions = { ...base, ...presets[modality], modality, minutes: 55 };
    const minutesOf = (focus: Focus, kind: string) =>
      generatePlan({ ...options, focus: [focus] }, 3)[0].blocks.find((b) => b.kind === kind)!.minutes;
    for (const [focus, kind] of Object.entries(main) as [Focus, string][]) {
      assert.ok(focusesFor(modality).includes(focus));
      assert.ok(minutesOf(focus, kind) > minutesOf('full', kind), `${modality} ${focus}`);
    }
    const wod = toWod(options, generatePlan(options, 3)[0]);
    assert.equal(wod.score_type, 'none');
    assert.ok(!/WOD|AMRAP|EMOM|RM/.test(wod.description), wod.description);
  }
});

test('una clase de yoga se mide en respiraciones y acaba en savasana', () => {
  for (const level of levels) for (const minutes of [30, 60, 90]) for (let seed = 0; seed < 20; seed++) {
    const [session] = generatePlan({ ...base, ...presets.yoga, modality: 'yoga', level, minutes }, seed);
    const last = session.blocks.at(-1)!;
    assert.equal(last.title, 'Relajación final');
    assert.match(last.items.at(-1)!.name, /^Savasana/);
    assert.match(last.items.at(-1)!.dose, /^\d+ min$/);
    for (const item of session.blocks.find((b) => b.kind === 'standing')!.items) assert.match(item.dose, /^\d+ respiraciones( por lado)?$/);
  }
});
