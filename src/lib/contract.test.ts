import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contractCopy, contractGaps, isTaxId, parseContract } from './contract.ts';

test('lee títulos, párrafos y listas', () => {
  assert.deepEqual(parseContract('# Uno\r\nHola\nque tal\n\nOtro **muy** claro\n## Dos\n- a\n  sigue\n- b\n\nFin'), [
    { kind: 'title', spans: [{ text: 'Uno' }] },
    { kind: 'paragraph', spans: [{ text: 'Hola que tal' }] },
    { kind: 'paragraph', spans: [{ text: 'Otro ' }, { text: 'muy', style: 'bold' }, { text: ' claro' }] },
    { kind: 'heading', spans: [{ text: 'Dos' }] },
    { kind: 'item', spans: [{ text: 'a sigue' }] },
    { kind: 'item', spans: [{ text: 'b' }] },
    { kind: 'paragraph', spans: [{ text: 'Fin' }] },
  ]);
  assert.deepEqual(parseContract(' \n'), []);
});

test('encuentra lo que falta por rellenar', () => {
  assert.deepEqual(contractGaps('Con NIF [[NIF]] y\n- en [[ciudad]] [1]'), ['NIF', 'ciudad']);
  assert.deepEqual(contractGaps('Completo'), []);
});

test('distingue un NIF', () => {
  for (const good of ['12345678Z', 'X1234567L', 'b-12345674', '12.345.678-z']) assert.ok(isTaxId(good), good);
  for (const bad of ['', '1234', 'B123456789', 'ABCDEFGHI']) assert.ok(!isTaxId(bad), bad);
});

test('la copia lleva el texto y quién lo aceptó', () => {
  const copy = contractCopy('# Contrato\nHola **a todos**', 'c-1', {
    company: 'Centro SL', tax_id: 'B12345674', address: 'Calle 1', signer: 'Ana', signer_id: '12345678Z', signer_role: 'Dueña',
    contact_email: 'a@t.test', account_email: 'b@t.test', accepted_at: '2026-12-28T09:05:00Z',
  }, 'Europe/Madrid');
  assert.match(copy, /^CONTRATO\n\nHola a todos\n\nACEPTACIÓN/);
  assert.match(copy, /Aceptado por: Ana, Dueña/);
  assert.match(copy, /28\/12\/2026, 10:05 \(Europe\/Madrid\)/);
  assert.match(copy, /c-1\n$/);
});
