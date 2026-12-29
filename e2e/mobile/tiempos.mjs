/**
 * Dice cuánto ha tardado cada recorrido, cuánto la app en abrirse y qué esperas han pasado de dos segundos,
 * para comparar una ejecución con otra sin descargar nada:
 *
 *   node e2e/mobile/tiempos.mjs pantallas
 *
 * Los móviles simulados van a su aire: vale para ver si algo se dispara, no para medir décimas.
 */
import { globSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const seconds = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const awaited = ({ command }) => command.assertConditionCommand?.condition?.visible?.textRegex;

for (const file of globSync(`${process.argv[2]}/*/*/commands.json`).sort()) {
  const steps = JSON.parse(readFileSync(file, 'utf8')).filter(({ metadata }) => metadata.status === 'COMPLETED');
  if (!steps.length) continue;
  const notes = [];
  let opening = null;
  for (const step of steps) {
    const { duration } = step.metadata;
    if (step.command.launchAppCommand) opening = duration;
    else if (awaited(step) && opening !== null) {
      // Abierta es cuando se ve lo primero que el recorrido espera.
      notes.push(`se abre en ${seconds(opening + duration)} («${awaited(step)}»)`);
      opening = null;
    } else if (awaited(step) && duration >= 2000) notes.push(`«${awaited(step)}» tarda ${seconds(duration)}`);
  }
  const last = steps.at(-1).metadata;
  const total = last.timestamp + last.duration - steps[0].metadata.timestamp;
  console.log([`${basename(dirname(file))}, ${Math.round(total / 1000)} s`, ...notes].join(' · '));
}
