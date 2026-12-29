/**
 * Mira en cada captura la franja de arriba, donde el móvil pone la hora y la batería:
 *
 *   node e2e/mobile/barra-de-estado.mjs pantallas iphone
 *
 * Falla si la hora no se lee (negra sobre un fondo oscuro, o blanca sobre uno claro) o si algo de la app pasa
 * por debajo. Los recorridos no lo notan: sin esto solo se ve mirando las capturas una a una.
 */
import { globSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { inflateSync } from 'node:zlib';

// El alto de la franja, respecto al ancho de la captura: algo menos que la barra del Pixel 7 y la del iPhone 17.
const BAR = { android: 0.115, iphone: 0.145 };
// A la izquierda, la hora. En el centro no hay nada del móvil: lo que se vea ahí es de la app.
const CLOCK = [0, 0.28];
const MIDDLE = [0.3, 0.66];

/** Las primeras filas de un PNG de 8 bits sin entrelazar, que es como los guardan los dos móviles. */
function top(file, share) {
  const bytes = readFileSync(file);
  const parts = [];
  let width, channels;
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      channels = { 2: 3, 6: 4 }[body[9]];
      if (body[8] !== 8 || !channels || body[12]) throw new Error(`${file}: no sé leer este PNG`);
    }
    if (type === 'IDAT') parts.push(body);
    at += 12 + length;
  }
  const packed = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const height = Math.round(width * share);
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = packed[y * (stride + 1)];
    const line = packed.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = pixels.subarray(y * stride, (y + 1) * stride);
    const above = y ? pixels.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0;
      const b = above ? above[x] : 0;
      const c = above && x >= channels ? above[x - channels] : 0;
      const nearest = Math.abs(b - c) <= Math.abs(a - c) && Math.abs(b - c) <= Math.abs(a + b - 2 * c) ? a
        : Math.abs(a - c) <= Math.abs(a + b - 2 * c) ? b : c;
      row[x] = (line[x] + [0, a, b, (a + b) >> 1, nearest][filter]) & 255;
    }
  }
  return { width, height, channels, pixels };
}

const luminance = ([r, g, b]) => [r, g, b]
  .map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4))
  .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

function look(file, share) {
  const { width, height, channels, pixels } = top(file, share);
  const colour = (x, y) => pixels.subarray((y * width + x) * channels, (y * width + x) * channels + 3);
  // El fondo es el color que más se repite en la franja.
  const seen = new Map();
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const key = colour(x, y).readUIntBE(0, 3);
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  const key = [...seen].sort((a, b) => b[1] - a[1])[0][0];
  const background = [key >> 16, (key >> 8) & 255, key & 255];
  const base = luminance(background);
  let readable = 0;
  let under = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = colour(x, y);
      const place = x / width;
      if (place >= CLOCK[0] && place < CLOCK[1] && contrast(luminance([r, g, b]), base) >= 3) readable++;
      if (place >= MIDDLE[0] && place < MIDDLE[1]
        && Math.abs(r - background[0]) + Math.abs(g - background[1]) + Math.abs(b - background[2]) > 18) under++;
    }
  }
  return { background: `#${key.toString(16).padStart(6, '0')}`, readable: readable >= 50, under: under > 5 };
}

const [folder, phone] = process.argv.slice(2);
if (!BAR[phone]) throw new Error('Di de qué móvil son las capturas: android o iphone');
const problems = [];
const files = globSync(`${folder}/*/*/takeScreenshot/*.png`).sort();
for (const file of files) {
  const name = `${basename(dirname(dirname(file)))}, ${basename(file, '.png')}`;
  const { background, readable, under } = look(file, BAR[phone]);
  if (!readable) problems.push(`${name}: la hora no se lee sobre el fondo ${background}`);
  if (under) problems.push(`${name}: algo de la app pasa por debajo de la hora y la batería`);
}
for (const problem of problems) console.log(`::error::${problem}`);
if (!files.length) console.log('No hay capturas en las que mirar la hora y la batería.');
else if (!problems.length) console.log(`La hora y la batería se leen en las ${files.length} capturas, y nada pasa por debajo.`);
process.exit(problems.length ? 1 : 0);
