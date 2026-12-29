/**
 * Dice qué textos había en la pantalla cuando se paró cada recorrido, para entenderlo sin descargar las capturas:
 *
 *   node e2e/mobile/que-se-veia.mjs pantallas
 */
import { globSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const texts = (node, found = []) => {
  const { text, accessibilityText } = node.attributes ?? {};
  for (const value of [text, accessibilityText]) if (value && !found.includes(value)) found.push(value);
  for (const child of node.children ?? []) texts(child, found);
  return found;
};

for (const file of globSync(`${process.argv[2]}/*/*/screen-hierarchy/*.json`).sort()) {
  const flow = basename(dirname(dirname(file)));
  console.log(`${flow}, ${basename(file, '.json')}: ${texts(JSON.parse(readFileSync(file, 'utf8'))).join(' | ')}`);
}
