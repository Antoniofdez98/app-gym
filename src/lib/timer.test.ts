import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clockText, cueBetween, DEFAULTS, digitsSize, readTimer, suggestTimer, timerAt, timerValues, type TimerConfig } from './timer.ts';

test('AMRAP: cuenta atrás después de prepararse', () => {
  const config: TimerConfig = { mode: 'amrap', seconds: 60 };
  assert.deepEqual(timerAt(config, 0), { phase: 'ready', clock: 10, round: 1, rounds: 1 });
  assert.equal(timerAt(config, 9.9).clock, 1);
  assert.deepEqual(timerAt(config, 10), { phase: 'work', clock: 60, round: 1, rounds: 1 });
  assert.equal(timerAt(config, 69.5).clock, 1);
  assert.equal(timerAt(config, 70).phase, 'done');
});

test('por tiempo: cuenta hacia delante y para en el límite, si lo hay', () => {
  assert.deepEqual(timerAt({ mode: 'forTime', cap: 120 }, 75.9), { phase: 'work', clock: 65, round: 1, rounds: 1 });
  assert.deepEqual(timerAt({ mode: 'forTime', cap: 120 }, 500), { phase: 'done', clock: 120, round: 1, rounds: 1 });
  assert.equal(timerAt({ mode: 'forTime', cap: null }, 7210).clock, 7200);
});

test('EMOM y Tabata: rondas y descansos', () => {
  const emom: TimerConfig = { mode: 'emom', every: 60, rounds: 3 };
  assert.deepEqual(timerAt(emom, 70), { phase: 'work', clock: 60, round: 2, rounds: 3 });
  assert.equal(timerAt(emom, 190).phase, 'done');
  const tabata: TimerConfig = { mode: 'tabata', work: 20, rest: 10, rounds: 2 };
  assert.deepEqual(timerAt(tabata, 31), { phase: 'rest', clock: 9, round: 1, rounds: 2 });
  assert.deepEqual(timerAt(tabata, 40), { phase: 'work', clock: 20, round: 2, rounds: 2 });
  assert.equal(timerAt(tabata, 60).phase, 'done'); // sin el último descanso
});

test('suena al cambiar de tramo y en los tres segundos de antes', () => {
  const tabata: TimerConfig = { mode: 'tabata', work: 20, rest: 10, rounds: 2 };
  assert.equal(cueBetween(tabata, 6.9, 7), 'tick');
  assert.equal(cueBetween(tabata, 5, 6), null);
  assert.equal(cueBetween(tabata, 9.9, 10), 'go');
  assert.equal(cueBetween(tabata, 10, 10.1), null); // una sola vez
  assert.equal(cueBetween(tabata, 29.9, 30), 'rest');
  assert.equal(cueBetween(tabata, 59.95, 60.05), 'end');
  assert.equal(cueBetween({ mode: 'forTime', cap: null }, 100, 5000), null);
});

test('enseña minutos, y horas si hacen falta', () => {
  assert.equal(clockText(5), '0:05');
  assert.equal(clockText(725), '12:05');
  assert.equal(clockText(4025), '1:07:05');
});

test('los números llenan el hueco y nunca tienen tamaño 0', () => {
  assert.equal(digitsSize('5:00', 0, 300), null); // antes de medir
  assert.equal(digitsSize('5:00', -32, 300), null);
  assert.equal(digitsSize('5:00', 240, 300), 100);
  assert.equal(digitsSize('5:00', 2400, 300), 300);
});

test('propone el cronómetro según el texto del WOD', () => {
  assert.deepEqual(suggestTimer('AMRAP 20 minutos:\n\n5 dominadas\n10 flexiones'), { mode: 'amrap', seconds: 1200 });
  assert.deepEqual(suggestTimer("12' AMRAP\n5 burpees"), { mode: 'amrap', seconds: 720 });
  assert.deepEqual(suggestTimer('21-15-9 por tiempo:\n\nThrusters\n\nLímite: 10 minutos'), { mode: 'forTime', cap: 600 });
  assert.deepEqual(suggestTimer('5 km corriendo'), { mode: 'forTime', cap: null });
  assert.deepEqual(suggestTimer('CALENTAMIENTO (10 min)\nEMOM 5\n\nWOD (16 min)\nEMOM 16 min: un ejercicio cada minuto'), { mode: 'emom', every: 60, rounds: 16 });
  assert.deepEqual(suggestTimer('WOD (12 min)\n40 s de trabajo y 20 s de descanso, 3 vueltas.'), { mode: 'tabata', work: 40, rest: 20, rounds: 12 });
  assert.equal(suggestTimer('Tabata de sentadillas').mode, 'tabata');
});

test('lo que se escribe en el formulario', () => {
  for (const config of Object.values(DEFAULTS)) assert.deepEqual(readTimer(config.mode, timerValues(config)), config);
  assert.deepEqual(readTimer('forTime', { cap: ' 15 ' }), { mode: 'forTime', cap: 900 });
  assert.equal(readTimer('amrap', { minutes: '' }), null);
  assert.equal(readTimer('amrap', { minutes: '0' }), null);
  assert.equal(readTimer('emom', { every: '60', rounds: '1,5' }), null);
  assert.equal(readTimer('tabata', { work: '20', rest: '10', rounds: '101' }), null);
  assert.equal(readTimer('tabata', { work: '20', rest: '0', rounds: '8' })?.mode, 'tabata');
});
