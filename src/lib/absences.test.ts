import assert from 'node:assert/strict';
import { test } from 'node:test';

import { absenceMessage, absenceReason, isBack, isSnoozed, whatsappNumber, type Absence } from './absences.ts';

const now = '2026-12-22';
const nerea: Absence = {
  profile_id: '1', full_name: 'Nerea Vidal', email: 'n@t.test', phone: null, kind: 'stopped', last_visit: '2026-12-03', days_away: 19,
  usual_per_week: 3.5, recent_per_week: 0.3, plan_ends_on: '2027-01-10', contacted_on: null, snoozed_until: null, photo: null,
};

test('explica por qué está en la lista', () => {
  assert.equal(absenceReason(nerea, now), 'Su última clase fue el 3 dic. Venía 4 días por semana.');
  assert.equal(absenceReason({ ...nerea, usual_per_week: null, plan_ends_on: '2026-12-10' }, now), 'Su última clase fue el 3 dic. Su tarifa acabó el 10 dic.');
  assert.equal(absenceReason({ ...nerea, kind: 'less' }, now), 'Ahora viene menos de 1 día por semana. Antes, 4 días por semana.');
  assert.equal(absenceReason({ ...nerea, kind: 'never', last_visit: null }, now), 'Tiene tarifa y aún no ha venido.');
});

test('el mensaje saluda por el nombre y dice de parte de quién', () => {
  assert.match(absenceMessage(nerea, 'Marta Admin', 'Box Demo'), /^Hola, Nerea\. Soy Marta, de Box Demo\. Hace días/);
});

test('sabe a quién se contactó y si ha vuelto', () => {
  const contacted = { ...nerea, contacted_on: '2026-12-10', snoozed_until: '2026-12-24' };
  assert.equal(isSnoozed(nerea, now), false);
  assert.equal(isSnoozed(contacted, now), true);
  assert.equal(isSnoozed(contacted, '2026-12-24'), false);
  assert.equal(isBack(contacted), false);
  assert.equal(isBack({ ...contacted, last_visit: '2026-12-11' }), true);
});

test('el número de WhatsApp lleva prefijo, y si no se sabe no se inventa', () => {
  assert.equal(whatsappNumber('612 34 56 78', 'Europe/Madrid'), '34612345678');
  assert.equal(whatsappNumber('+34 612-345-678', 'America/Bogota'), '34612345678');
  assert.equal(whatsappNumber('0044 7911 123456', 'Europe/Madrid'), '447911123456');
  assert.equal(whatsappNumber('912 345 678', 'Europe/Madrid'), null);
  assert.equal(whatsappNumber('612345678', 'America/Bogota'), null);
  assert.equal(whatsappNumber(null, 'Europe/Madrid'), null);
});
