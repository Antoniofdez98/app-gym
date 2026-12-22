import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, formatScore, longDay, money, parseDate, parseDuration, parseNumber, parseTime, shortDate, today, trainingDays } from './format.ts';

test('el día de hoy es el del gimnasio, no el del dispositivo', () => {
  const night = new Date('2026-12-31T23:30:00Z');
  assert.equal(today('Europe/Madrid', night), '2027-01-01');
  assert.equal(today('America/Bogota', night), '2026-12-31');
});

test('sumar días cruza meses y cambios de hora', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
});

test('reparte los entrenamientos por días de la semana', () => {
  assert.deepEqual(trainingDays('2026-12-25', [1, 3, 5], 4), ['2026-12-25', '2026-12-28', '2026-12-30', '2027-01-01']);
  assert.deepEqual(trainingDays('2026-12-26', [7], 1), ['2026-12-27']);
  assert.deepEqual(trainingDays('2026-12-26', [], 3), []);
});

test('nombres de los días', () => {
  assert.equal(longDay('2026-12-22'), 'Martes 22 de diciembre');
  assert.equal(longDay('2026-12-23', '2026-12-22'), 'Mañana');
});

test('fechas y horas escritas a mano', () => {
  assert.equal(parseDate('5/1/2027'), '2027-01-05');
  assert.equal(parseDate(shortDate('2026-12-22')), '2026-12-22');
  assert.equal(parseDate('31/2/2027'), null);
  assert.equal(parseDate('mañana'), null);
  assert.equal(parseTime('7:30'), '07:30');
  assert.equal(parseTime('24:00'), null);
});

test('números, dinero y resultados', () => {
  assert.equal(parseNumber('82,5'), 82.5);
  assert.equal(parseNumber('-3'), null);
  assert.equal(money(7500), '75 €');
  assert.equal(money(5990), '59,90 €');
  assert.equal(parseDuration('8:05'), 485);
  assert.equal(parseDuration('8:65'), null);
  assert.equal(parseDuration('0:00'), null);
  assert.equal(formatScore('time', 485, 0), '8:05');
  assert.equal(formatScore('rounds_reps', 18, 7), '18 + 7');
  assert.equal(formatScore('weight', 82.5, 0), '82,5 kg');
});
