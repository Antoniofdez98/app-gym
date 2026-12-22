import { addDays, parseDate, parseInteger, type Day } from '../format.ts';
import type { Table } from './table.ts';

/** Lo que se aprovecha del archivo. Todo menos el correo puede faltar. */
export const FIELDS = {
  email: 'Correo',
  name: 'Nombre',
  surname: 'Apellidos',
  phone: 'Teléfono',
  plan: 'Tarifa',
  ends: 'Fecha en que acaba la tarifa',
  credits: 'Clases que le quedan',
  paid: 'Si está pagada',
  active: 'Si sigue de alta',
} as const;
export type FieldName = keyof typeof FIELDS;
/** En qué columna está cada dato; null si no viene. */
export type Mapping = Record<FieldName, number | null>;

export type Sheet = { columns: string[]; rows: Table };

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Separa los títulos de las columnas de los datos, aunque haya algo escrito encima. */
export function toSheet(table: Table): Sheet {
  const width = Math.max(...table.map((row) => row.length));
  const firstEmail = table.findIndex((row) => row.some((cell) => EMAIL.test(cell)));
  const header = table.slice(0, firstEmail < 0 ? 1 : firstEmail).findLastIndex((row) => row.filter(Boolean).length > 1);
  return {
    columns: Array.from({ length: width }, (_, i) => (header >= 0 && table[header][i]) || `Columna ${i + 1}`),
    rows: table.slice(header + 1),
  };
}

// En orden: cada columna se queda con lo primero que encaje.
const TITLES: [FieldName, RegExp][] = [
  ['email', /\b(e ?mail|correo)/],
  ['phone', /\b(telefono|tel|tlf|tfno|movil|phone|whatsapp)\b/],
  ['surname', /\b(apellidos?|surname|last name)\b/],
  ['ends', /\b(fin|final|finaliza|acaba|caduca|caducidad|vence|vencimiento|hasta|expira|renovacion|renueva|proximo|proxima|validez|end|ends|expires|expiry)\b/],
  ['credits', /\b(restantes?|quedan|disponibles?|saldo|creditos?|credits|clases|sesiones)\b/],
  ['paid', /\b(pagad[oa]|pago|cobrad[oa]|paid)\b/],
  ['active', /\b(estado|situacion|activ[oa]|status|active)\b/],
  ['plan', /\b(tarifa|plan|cuota|bono|abono|membresia|suscripcion|membership)\b/],
  ['name', /\b(nombre|name|atleta|socio|cliente|usuario|alumno|miembro)\b/],
];

/** Lo que tiene que haber en una columna para darla por buena, además del título. */
const LOOKS: Partial<Record<FieldName, (cell: string) => boolean>> = {
  email: (cell) => EMAIL.test(cell),
  phone: (cell) => (cell.match(/\d/g)?.length ?? 0) >= 6,
  ends: (cell) => readDate(cell) !== null,
  credits: (cell) => parseInteger(cell) !== null && Number(cell) < 1000,
  paid: (cell) => yesNo(cell) !== null,
  active: (cell) => yesNo(cell) !== null || GONE.test(plain(cell)),
  plan: (cell) => readDate(cell) === null && !/^[\d.,\s€]+$/.test(cell),
  name: (cell) => /[a-z]/.test(plain(cell)) && !EMAIL.test(cell),
};

export function guessMapping({ columns, rows }: Sheet): Mapping {
  const mapping = Object.fromEntries(Object.keys(FIELDS).map((field) => [field, null])) as Mapping;
  const looks = (field: FieldName, column: number) => {
    const cells = rows.slice(0, 200).map((row) => row[column] ?? '').filter(Boolean);
    const test = LOOKS[field];
    return cells.length > 0 && (!test || cells.filter(test).length >= cells.length * 0.6);
  };
  const free = (column: number) => !Object.values(mapping).includes(column);
  for (const [field, title] of TITLES) {
    const column = columns.findIndex((name, i) => free(i) && title.test(plain(name)) && looks(field, i));
    if (column >= 0) mapping[field] = column;
  }
  // Sin títulos, el correo se reconoce solo.
  if (mapping.email === null) {
    const column = columns.findIndex((_, i) => looks('email', i));
    if (column >= 0) mapping.email = column;
  }
  return mapping;
}

const GONE = /^(no|n|false|falso|0|baja|de baja|inactiv[oa]|cancelad[oa]|bloquead[oa]|suspendid[oa]|inactive|cancelled)$/;
const NO = /^(no|n|false|falso|0|pendiente|impagad[oa]|sin pagar|debe|unpaid)$/;
const YES = /^(si|s|x|true|verdadero|1|alta|de alta|activ[oa]|pagad[oa]|cobrad[oa]|ok|yes|y|active|paid)$/;
/** null si no se entiende. */
function yesNo(cell: string): boolean | null {
  const text = plain(cell);
  return YES.test(text) ? true : NO.test(text) ? false : null;
}

/** `31/12/2026`, `31/12/26`, `2026-12-31`, con hora o sin ella, o el número de serie de Excel. */
export function readDate(cell: string): Day | null {
  const text = cell.trim();
  if (/^\d{5}(\.\d+)?$/.test(text)) return addDays('1899-12-30', Math.floor(Number(text)));
  const [day] = text.split(/[T\s]/);
  const iso = day.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) return parseDate(`${iso[3]}/${iso[2]}/${iso[1]}`);
  return parseDate(day.replace(/^(\d{1,2}[/\-.]\d{1,2}[/\-.])(\d{2})$/, '$120$2'));
}

export type ImportedMember = {
  email: string;
  full_name: string;
  phone: string | null;
  /** El nombre de la tarifa en el archivo. */
  plan: string | null;
  ends_on: Day | null;
  credits: number | null;
  paid: boolean;
};
export type Skipped = { who: string; why: 'no_email' | 'repeated' | 'inactive' };

export function readMembers({ rows }: Sheet, mapping: Mapping): { members: ImportedMember[]; skipped: Skipped[] } {
  const members = new Map<string, ImportedMember>();
  const skipped: Skipped[] = [];
  for (const row of rows) {
    const get = (field: FieldName) => (mapping[field] === null ? '' : row[mapping[field]] ?? '');
    const email = get('email').toLowerCase().replace(/^mailto:/, '');
    const name = [get('name'), get('surname')].filter(Boolean).join(' ').slice(0, 80).trim();
    const who = name || email || row.filter(Boolean).slice(0, 2).join(' ');
    if (GONE.test(plain(get('active')))) skipped.push({ who, why: 'inactive' });
    else if (!EMAIL.test(email) || email.length > 254) skipped.push({ who, why: 'no_email' });
    else if (members.has(email)) skipped.push({ who, why: 'repeated' });
    else {
      members.set(email, {
        email,
        full_name: name || email.split('@')[0].slice(0, 80),
        phone: get('phone').slice(0, 30).trim() || null,
        plan: get('plan') || null,
        ends_on: readDate(get('ends')),
        credits: parseInteger(get('credits')),
        paid: yesNo(get('paid')) ?? true,
      });
    }
  }
  return { members: [...members.values()], skipped };
}

/** Las tarifas que aparecen en el archivo, con cuánta gente tiene cada una. */
export function countPlans(members: ImportedMember[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { plan } of members) if (plan) counts.set(plan, (counts.get(plan) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

export const samePlan = (a: string, b: string) => plain(a) === plain(b);
