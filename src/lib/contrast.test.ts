import assert from 'node:assert/strict';
import { test } from 'node:test';

import { brandColors, contrast, inkOn, parseHex, pngRatio } from './contrast.ts';

const themes = {
  claro: { background: '#FFFFFF', sunken: '#E4E6EA' },
  oscuro: { background: '#0D0E10', sunken: '#2A2D33' },
};

test('cualquier color de gimnasio se puede leer en los dos temas', () => {
  const steps = ['00', '33', '66', '99', 'CC', 'FF'];
  for (const [name, theme] of Object.entries(themes)) {
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const hex = `#${r}${g}${b}`;
      const c = brandColors(hex, theme);
      assert.ok(contrast(c.onPrimary, c.primary) >= 4.5, `${name} ${hex}: texto del botón`);
      assert.ok(contrast(c.accent, theme.background) >= 4.5, `${name} ${hex}: texto`);
      assert.ok(contrast(c.accent, theme.sunken) >= 4.5, `${name} ${hex}: texto en etiqueta`);
      assert.ok(contrast(c.primaryEdge, theme.background) >= 3, `${name} ${hex}: borde`);
    }
  }
});

test('un color que ya se ve bien no se toca', () => {
  assert.equal(brandColors('#1D4ED8', themes.claro).primary, '#1D4ED8');
  assert.equal(brandColors('#FFD500', themes.claro).primary, '#FFD500');
  assert.equal(brandColors('#FFD500', themes.oscuro).primary, '#FFD500');
  assert.notEqual(brandColors('#000000', themes.oscuro).primary, '#000000');
  assert.equal(inkOn('#FFD500'), '#16233F');
});

test('parseHex', () => {
  assert.equal(parseHex(' 1e88e5 '), '#1E88E5');
  assert.equal(parseHex('#18e'), '#1188EE');
  assert.equal(parseHex('azul'), null);
  assert.equal(parseHex('#12345'), null);
});

test('pngRatio', () => {
  const head = Buffer.alloc(24);
  head.writeUInt32BE(480, 16);
  head.writeUInt32BE(120, 20);
  assert.equal(pngRatio(`data:image/png;base64,${head.toString('base64')}`), 4);
});
