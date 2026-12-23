import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bestByReps, bestRecord, oneRepMax, parseLongTime, percentOf, recordExercises, recordText, searchExercises, type PersonalRecord,
} from './records.ts';

let n = 0;
const mark = (values: Partial<PersonalRecord>): PersonalRecord => ({
  id: `${++n}`, exercise: 'back-squat', score_type: 'weight', score: 100, extra_reps: 0, reps: 1, rx: true, day: '2026-12-01', ...values,
});

test('el catálogo no repite identificadores y todos valen en la base de datos', () => {
  assert.equal(new Set(recordExercises.map((e) => e.id)).size, recordExercises.length);
  for (const e of recordExercises) assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test('se busca sin tildes y también por el nombre en inglés', () => {
  assert.deepEqual(searchExercises('sentadilla FRONTAL', null).map((e) => e.id), ['front-squat']);
  assert.ok(searchExercises('squat', null).some((e) => e.id === 'back-squat'));
  assert.deepEqual(searchExercises('maraton', 'distance').map((e) => e.id), ['run-half', 'run-marathon']);
  assert.equal(searchExercises('maraton', 'girls').length, 0);
});

test('en tiempo gana el menor, en lo demás el mayor, y RX a lo escalado', () => {
  const time = { score_type: 'time', reps: null } as const;
  assert.equal(bestRecord([mark({ ...time, score: 200 }), mark({ ...time, score: 180 })])!.score, 180);
  assert.equal(bestRecord([mark({ ...time, score: 200 }), mark({ ...time, score: 150, rx: false })])!.score, 200);
  const rounds = { score_type: 'rounds_reps', reps: null, score: 18 } as const;
  assert.equal(bestRecord([mark({ ...rounds, extra_reps: 3 }), mark({ ...rounds, extra_reps: 9 })])!.extra_reps, 9);
  assert.equal(bestRecord([mark({ day: '2026-12-09' }), mark({ day: '2026-11-01' })])!.day, '2026-11-01');
  assert.equal(bestRecord([]), undefined);
});

test('pesos: mejor por repeticiones, 1RM y porcentajes', () => {
  const rows = [mark({ score: 100 }), mark({ score: 90, reps: 5 }), mark({ score: 85, reps: 5 })];
  assert.deepEqual(bestByReps(rows).map((r) => [r.reps, r.score]), [[1, 100], [5, 90]]);
  assert.deepEqual(oneRepMax(rows), { kg: 105, estimated: true });
  assert.deepEqual(oneRepMax([mark({ score: 110 }), mark({ score: 90, reps: 5 })]), { kg: 110, estimated: false });
  assert.equal(oneRepMax([mark({ reps: 20 })]), null); // con 20 no se puede estimar
  assert.equal(percentOf(105, 70), 73.5);
});

test('se leen y se escriben tiempos con horas', () => {
  assert.equal(parseLongTime('8:45'), 525);
  assert.equal(parseLongTime('75:30'), 4530);
  assert.equal(parseLongTime('1:15:30'), 4530);
  assert.equal(parseLongTime('1:75:30'), null);
  assert.equal(parseLongTime('0:00'), null);
  assert.equal(recordText(mark({ score_type: 'time', reps: null, score: 4530 })), '1:15:30');
  assert.equal(recordText(mark({ score: 92.5, reps: 3 })), '92,5 kg × 3');
});
