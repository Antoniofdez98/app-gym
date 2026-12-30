import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ago, percent, problems, uptime, type PlatformStatus } from './platform.ts';

const now = new Date('2026-12-23T12:00:00Z');
const before = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
const fine: PlatformStatus = {
  web: { at: before(5), ok: true, detail: 'HTTP 200' }, days: [], errors: [], jobs: [],
  push: { devices: 0, waiting: 0, retrying: 0 }, accounts: { total: 1, week: 0, unconfirmed: 0 },
  payments: { gyms: 1, subscriptions: 4, processing: 0, late: 0, stale: 0 },
  alerts: { on: true, last_at: null, waiting: 0, stuck: 0 },
  backup: { at: before(600), bytes: 1_000_000 }, database: { bytes: 15_000_000, migration: '1' },
};

test('sin nada raro no hay problemas, tampoco si aún no se vigila la web', () => {
  assert.deepEqual(problems(fine, now), []);
  assert.deepEqual(problems({ ...fine, web: null }, now), []);
});

test('avisa de la web caída y de las comprobaciones paradas', () => {
  assert.match(problems({ ...fine, web: { at: before(5), ok: false, detail: 'HTTP 503' } }, now)[0].text, /no responde \(HTTP 503\)/);
  assert.match(problems({ ...fine, web: { at: before(60), ok: true, detail: null } }, now)[0].text, /desde hace 1 h/);
});

test('lo grave va antes, y una tarea que ya se ha recuperado no cuenta', () => {
  const job = { name: 'push', failed: 2, last_at: before(30), message: null };
  const error = { id: '1', message: 'x', screen: '/', platform: 'web' as const, version: '1', times: 3, first_at: before(9000), last_at: before(10) };
  assert.deepEqual(problems({ ...fine, errors: [error], jobs: [{ ...job, failing: true }] }, now).map((p) => p.tone), ['danger', 'warning']);
  assert.deepEqual(problems({ ...fine, errors: [{ ...error, last_at: before(2000) }], jobs: [{ ...job, failing: false }] }, now), []);
});

test('avisa en rojo de los cobros que se quedan a medias, y no de los que siguen su curso', () => {
  const both = problems({ ...fine, payments: { ...fine.payments, late: 1, stale: 2 } }, now);
  assert.deepEqual(both.map((p) => p.tone), ['danger']);
  assert.match(both[0].text, /^1 cuota lleva más de un día sin renovarse y 2 pagos llevan más de 15 días en curso\. /);
  assert.match(problems({ ...fine, payments: { ...fine.payments, late: 3 } }, now)[0].text, /^3 cuotas llevan más de un día sin renovarse\. /);
  assert.deepEqual(problems({ ...fine, payments: { ...fine.payments, processing: 5 } }, now), []);
});

test('avisa en rojo de un correo de aviso que no sale, y no de los que esperan su turno ni de tenerlos apagados', () => {
  const stuck = problems({ ...fine, alerts: { ...fine.alerts, waiting: 2, stuck: 1 } }, now);
  assert.deepEqual(stuck.map((p) => p.tone), ['danger']);
  assert.match(stuck[0].text, /^1 correo de aviso lleva más de media hora sin salir\. /);
  assert.deepEqual(problems({ ...fine, alerts: { ...fine.alerts, waiting: 1 } }, now), []);
  assert.deepEqual(problems({ ...fine, alerts: { ...fine.alerts, on: false } }, now), []);
});

test('avisa si no hay copia de seguridad o se ha dejado de hacer', () => {
  assert.equal(problems({ ...fine, backup: null }, now)[0].tone, 'warning');
  assert.match(problems({ ...fine, backup: { at: before(3000), bytes: 1 } }, now)[0].text, /es de hace 2 días/);
});

test('avisa antes de llenar la base de datos', () => {
  assert.equal(problems({ ...fine, database: { bytes: 450 * 1024 * 1024, migration: '1' } }, now)[0].tone, 'warning');
});

test('disponibilidad', () => {
  assert.equal(uptime([]), null);
  assert.equal(uptime([{ day: 'a', expected: 144, done: 145, ok: 145 }]), 1);
  assert.equal(uptime([{ day: 'a', expected: 100, done: 90, ok: 80 }, { day: 'b', expected: 100, done: 100, ok: 100 }]), 0.9);
  assert.equal(percent(1), '100 %');
  assert.equal(percent(0.99996), '99,9 %');
});

test('hace cuánto', () => {
  assert.deepEqual([0, 5, 60, 1440, 5000].map((m) => ago(before(m), now)), ['ahora mismo', 'hace 5 min', 'hace 1 h', 'hace 1 día', 'hace 3 días']);
});
