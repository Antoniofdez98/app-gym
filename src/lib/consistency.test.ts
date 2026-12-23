import assert from 'node:assert/strict';
import { test } from 'node:test';

import { consistencyText, nextMilestone } from './consistency.ts';

test('la siguiente cifra redonda', () => {
  assert.deepEqual([0, 9, 10, 49, 50, 99, 100, 253].map(nextMilestone), [10, 10, 25, 50, 100, 100, 200, 300]);
});

test('anima según cómo vaya la racha', () => {
  const at = (weeks: number, best_weeks: number, this_week: number) => consistencyText({ weeks, best_weeks, this_week, this_year: 0, total: 0 });
  assert.equal(at(0, 0, 0), 'Ven esta semana y empieza una racha.');
  assert.match(at(0, 6, 0), /mejor racha fue de 6/);
  assert.equal(at(4, 6, 0), 'Ven esta semana y serán 5.');
  assert.equal(at(6, 6, 2), 'Es tu mejor racha.');
  assert.equal(at(3, 6, 1), 'Tu mejor racha es de 6 semanas.');
  assert.equal(at(1, 1, 1), 'Vuelve la semana que viene y serán 2.');
});
