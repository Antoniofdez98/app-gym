import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays, cancelLimit, compactDate, deadlineLabel, formatScore, listText, longDay, minutesUntil, money, monthDays, monthEnd, monthName, moveMonth, openingText, parseDate, parseNumber, parseTime,
  planClasses, readScore, shortDate, startTimes, today, trainingDays, weekStart,
} from './format.ts';

test('el día de hoy es el del gimnasio, no el del dispositivo', () => {
  const night = new Date('2026-12-31T23:30:00Z');
  assert.equal(today('Europe/Madrid', night), '2027-01-01');
  assert.equal(today('America/Bogota', night), '2026-12-31');
});

test('lo que falta para la clase va con la hora del gimnasio', () => {
  const now = new Date('2026-12-22T17:45:00Z');
  assert.equal(minutesUntil('2026-12-22', '19:00', 'Europe/Madrid', now), 15);
  assert.equal(minutesUntil('2026-12-22', '18:30:00', 'Europe/Madrid', now), -15);
  assert.equal(minutesUntil('2026-12-23', '00:10', 'Europe/Madrid', new Date('2026-12-22T22:50:00Z')), 20);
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

test('el calendario empieza en lunes y no pierde días', () => {
  assert.equal(monthName('2027-02-14'), 'Febrero 2027');
  assert.equal(moveMonth('2027-01-31', 1), '2027-02-01');
  assert.equal(moveMonth('2027-01-31', -1), '2026-12-01');
  const may = monthDays('2027-05-20'); // el 1 de mayo de 2027 es sábado
  assert.deepEqual(may.slice(0, 6), [null, null, null, null, null, '2027-05-01']);
  assert.equal(may.at(-1), '2027-05-31');
});

test('fechas cortas y enumeraciones', () => {
  assert.equal(compactDate('2026-12-24', '2026-12-22'), '24 dic');
  assert.equal(compactDate('2027-01-16', '2026-12-22'), '16 ene');
  assert.equal(compactDate('2027-12-16', '2026-12-22'), '16 dic 2027');
  assert.equal(listText(['el nombre', 'el precio', 'el día']), 'el nombre, el precio y el día');
  assert.equal(listText(['el nombre']), 'el nombre');
});

test('fechas y horas escritas a mano', () => {
  assert.equal(parseDate('5/1/2027'), '2027-01-05');
  assert.equal(parseDate(shortDate('2026-12-22')), '2026-12-22');
  assert.equal(parseDate('31/2/2027'), null);
  assert.equal(parseDate('mañana'), null);
  assert.equal(parseTime('7:30'), '07:30');
  assert.equal(parseTime('24:00'), null);
});

test('las horas de inicio salen de la primera, la última y la duración', () => {
  assert.deepEqual(startTimes('09:00', '10:30', 30), ['09:00', '09:30', '10:00', '10:30']);
  assert.deepEqual(startTimes('09:15', '11:00', 45), ['09:15', '10:00', '10:45']);
  assert.deepEqual(startTimes('23:00', '23:59', 60), ['23:00']);
  assert.deepEqual(startTimes('10:00', '09:00', 60), []);
});

test('números, dinero y resultados', () => {
  assert.equal(parseNumber('82,5'), 82.5);
  assert.equal(parseNumber('-3'), null);
  assert.equal(money(7500), '75 €');
  assert.equal(money(5990), '59,90 €');
  assert.deepEqual(readScore('time', '8', '5'), { score: 485, extra_reps: 0 });
  assert.deepEqual(readScore('time', '8', ''), { score: 480, extra_reps: 0 });
  assert.deepEqual(readScore('time', '', '50'), { score: 50, extra_reps: 0 });
  assert.equal(readScore('time', '8', '65'), null);
  assert.equal(readScore('time', '0', '00'), null);
  assert.equal(readScore('time', '', ''), null);
  assert.deepEqual(readScore('rounds_reps', '5', ''), { score: 5, extra_reps: 0 });
  assert.deepEqual(readScore('rounds_reps', '0', '12'), { score: 0, extra_reps: 12 });
  assert.equal(readScore('rounds_reps', '', '12'), null);
  assert.deepEqual(readScore('weight', '82,5', ''), { score: 82.5, extra_reps: 0 });
  assert.equal(readScore('reps', '12,5', ''), null);
  assert.equal(formatScore('time', 485, 0), '8:05');
  assert.equal(formatScore('rounds_reps', 18, 7), '18 + 7');
  assert.equal(formatScore('weight', 82.5, 0), '82,5 kg');
});

test('el mes natural acaba su último día', () => {
  assert.equal(monthEnd('2026-12-22'), '2026-12-31');
  assert.equal(monthEnd('2028-02-29'), '2028-02-29');
});

test('cada tarifa dice cuántas clases da', () => {
  const plan = { kind: 'monthly', credits: null, weekly_limit: null, valid_days: null };
  assert.equal(planClasses(plan), 'Clases ilimitadas');
  assert.equal(planClasses({ ...plan, credits: 12 }), '12 clases al mes');
  assert.equal(planClasses({ ...plan, weekly_limit: 1 }), '1 clase por semana');
  assert.equal(planClasses({ kind: 'pack', credits: 10, weekly_limit: null, valid_days: 90 }), '10 clases, caduca a los 90 días');
});

test('el plazo para cancelar se dice en horas y con el día si no es el de la clase', () => {
  assert.deepEqual([0, 30, 60, 90, 120, 1440].map(deadlineLabel),
    ['Hasta que empieza', '30 min antes', '1 hora antes', '90 min antes', '2 horas antes', '1 día antes']);
  assert.equal(cancelLimit('19:00', 120), 'las 17:00');
  assert.equal(cancelLimit('19:00', 0), 'las 19:00');
  assert.equal(cancelLimit('02:00', 120), 'las 00:00');
  assert.equal(cancelLimit('03:00', 120), 'la 01:00');
  assert.equal(cancelLimit('07:00', 720), 'las 19:00 del día anterior');
  assert.equal(cancelLimit('07:00', 2880), 'las 07:00 de dos días antes');
});

test('la semana empieza en lunes', () => {
  assert.equal(weekStart('2026-12-21'), '2026-12-21');
  assert.equal(weekStart('2026-12-27'), '2026-12-21');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
});

test('cuándo se abren las reservas', () => {
  assert.equal(openingText('2026-12-27', '20:00', '2026-12-24'), 'el domingo 27 de diciembre a las 20:00');
  assert.equal(openingText('2026-12-27', '20:00', '2026-12-27'), 'hoy a las 20:00');
  assert.equal(openingText('2026-12-27', '01:00', '2026-12-26'), 'mañana a la 01:00');
  assert.equal(openingText('2026-12-27', '00:00', '2026-12-24'), 'el domingo 27 de diciembre');
});
