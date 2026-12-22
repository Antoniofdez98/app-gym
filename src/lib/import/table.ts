import { strFromU8, strToU8, unzipSync } from 'fflate';

/** Filas de celdas, tal como vienen. Las fechas de Excel llegan como número de serie. */
export type Table = string[][];

/** Lo que se acepta: de sobra para miles de socios, y evita bloquear el móvil. */
const MAX_BYTES = 5_000_000;
const MAX_UNZIPPED = 40_000_000;

const fail = (code: string) => { throw new Error(code); };

/** Lee un Excel (.xlsx), un CSV o una página con una tabla, que es lo que algunas webs llaman .xls. */
export function readFile(bytes: Uint8Array): Table {
  if (bytes.length > MAX_BYTES) fail('file_too_big');
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readXlsx(bytes);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) fail('old_excel');
  return readText(decode(bytes));
}

/** Un CSV, una tabla HTML o celdas copiadas de una hoja de cálculo o de una web. */
export function readText(text: string): Table {
  const table = /<table[\s>]/i.test(text) ? readHtml(text) : readCsv(text);
  const rows = table.map((row) => row.map((cell) => cell.replace(/\s+/g, ' ').trim())).filter((row) => row.some(Boolean));
  return rows.length ? rows : fail('empty_file')!;
}

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    let text = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) text += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
    return text;
  }
  // Excel en Windows guarda los CSV en Latin-1. Si al volver a codificar no sale lo mismo, no era UTF-8.
  let text = '';
  try { text = strFromU8(bytes); } catch { /* no era UTF-8 */ }
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const again = strToU8(text.replace(/^\uFEFF/, ''));
  const same = again.length === bytes.length - bom && again.every((byte, i) => byte === bytes[i + bom]);
  return same ? text.replace(/^\uFEFF/, '') : strFromU8(bytes, true);
}

function readCsv(source: string): Table {
  // Excel puede empezar el archivo con «sep=;».
  const declared = source.match(/^sep=(.)\r?\n/i);
  const text = declared ? source.slice(declared[0].length) : source;
  const separator = declared?.[1] ?? guessSeparator(text);
  const rows: Table = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => { rows.at(-1)!.push(cell); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (char === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (char === separator) endCell();
    else if (char === '\n') { endCell(); rows.push([]); }
    else if (char !== '\r') cell += char;
  }
  endCell();
  return rows;
}

/** El que más se repite en las primeras líneas, sin contar lo que va entre comillas. */
function guessSeparator(text: string): string {
  const sample = text.slice(0, 5000).replace(/"[^"]*"/g, '');
  const count = (separator: string) => sample.split(separator).length;
  return ['\t', ';', ','].reduce((best, next) => (count(next) > count(best) ? next : best));
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const LETTERS: Record<string, string> = {
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', ccedil: 'ç', agrave: 'à', egrave: 'è', ograve: 'ò', euro: '€',
};
const unescape = (text: string) => text.replace(/&(#x?[\da-f]+|\w+);/gi, (all, name: string) => {
  if (name[0] !== '#') {
    const letter = LETTERS[name.toLowerCase()];
    return ENTITIES[name] ?? (letter && name[0] !== name[0].toLowerCase() ? letter.toUpperCase() : letter) ?? all;
  }
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

function readHtml(html: string): Table {
  return [...html.matchAll(/<tr[\s>][\s\S]*?(?=<\/tr>|<tr[\s>]|$)/gi)].map(([row]) =>
    [...row.matchAll(/<t[dh](?:\s[^>]*)?>([\s\S]*?)(?=<\/t[dh]>|<t[dh][\s>]|$)/gi)].map(([, cell]) => unescape(cell.replace(/<[^>]*>/g, ' '))));
}

/** La primera hoja. Solo valores: ni fórmulas, ni formatos. */
function readXlsx(bytes: Uint8Array): Table {
  const files = unzip(bytes);
  // Algunos programas escriben las etiquetas con prefijo: <x:row>.
  const xml = (name: string) => (files[name] ? strFromU8(files[name]).replace(/<(\/?)\w+:/g, '<$1') : '');
  const sheetId = xml('xl/workbook.xml').match(/<sheet\s[^>]*?\w+:id="([^"]+)"/)?.[1];
  const target = [...xml('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s[^>]*>/g)]
    .find(([tag]) => attribute(tag, 'Id') === sheetId)?.[0];
  const path = target && attribute(target, 'Target')!.replace(/^\/?(xl\/)?/, 'xl/');
  const sheet = xml(path ?? 'xl/worksheets/sheet1.xml');
  if (!sheet) fail('unreadable_file');

  const texts = (source: string) => [...source.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(([, t]) => unescape(t)).join('');
  const shared = [...xml('xl/sharedStrings.xml').matchAll(/<si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(([, si]) => texts(si ?? ''));
  const rows: Table = [];
  for (const [, row] of sheet.matchAll(/<row(?:\s[^>]*[^/])?>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const [, attributes, body = ''] of row.matchAll(/<c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const letters = attribute(attributes, 'r')?.match(/^[A-Z]{1,3}/)?.[0];
      const column = letters ? [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1 : cells.length;
      const type = attribute(attributes, 't');
      const value = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1] ?? '';
      while (cells.length < column) cells.push('');
      cells[column] = (type === 's' ? shared[Number(value)] ?? '' : type === 'inlineStr' ? texts(body)
        // 6.00123456E8 -> 600123456
        : !type || type === 'n' ? value && String(Number(value)) : unescape(value)).replace(/\s+/g, ' ').trim();
    }
    if (cells.some(Boolean)) rows.push(cells);
  }
  return rows.length ? rows : fail('empty_file')!;
}

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

function unzip(bytes: Uint8Array) {
  let total = 0;
  try {
    return unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!/^xl\/(workbook\.xml|_rels\/|sharedStrings\.xml|worksheets\/[^/]+\.xml)/.test(name)) return false;
        total += originalSize;
        return total <= MAX_UNZIPPED;
      },
    });
  } catch {
    return fail('unreadable_file')!;
  }
}
