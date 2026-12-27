// El contrato de datos se escribe en un Markdown muy corto: «# » y «## » para los títulos, «- » para las
// listas, **negrita** y [[lo que falta por rellenar]]. Nada más tiene un significado especial.

export type Span = { text: string; style?: 'bold' | 'gap' };
export type Block = { kind: 'title' | 'heading' | 'paragraph' | 'item'; spans: Span[] };

const spansOf = (text: string): Span[] =>
  text.split(/(\*\*.+?\*\*|\[\[.+?\]\])/).filter(Boolean).map((part) =>
    part.startsWith('**') && part.length > 4 ? { text: part.slice(2, -2), style: 'bold' }
      : part.startsWith('[[') && part.endsWith(']]') ? { text: part.slice(2, -2), style: 'gap' }
        : { text: part });

const MARKS = [['# ', 'title'], ['## ', 'heading'], ['- ', 'item']] as const;

/** Las líneas seguidas son un mismo párrafo; una en blanco los separa. */
export function parseContract(body: string): Block[] {
  const blocks: { kind: Block['kind']; text: string }[] = [];
  let open = false;
  for (const line of body.split(/\r?\n/).map((l) => l.trim())) {
    const mark = MARKS.find(([start]) => line.startsWith(start));
    if (!line) open = false;
    else if (mark) {
      blocks.push({ kind: mark[1], text: line.slice(mark[0].length).trim() });
      open = mark[1] === 'item';
    } else if (open) blocks[blocks.length - 1].text += ` ${line}`;
    else {
      blocks.push({ kind: 'paragraph', text: line });
      open = true;
    }
  }
  return blocks.map(({ kind, text }) => ({ kind, spans: spansOf(text) }));
}

/** Los huecos que quedan. El servidor no deja activar un texto que tenga alguno. */
export const contractGaps = (body: string) =>
  parseContract(body).flatMap((b) => b.spans).filter((s) => s.style === 'gap').map((s) => s.text);

/** «b-1234567.4» -> «B12345674». Lo mismo hace el servidor. */
export const cleanTaxId = (text: string) => text.replace(/[\s.-]/g, '').toUpperCase();
/** Un NIF, sea de persona (DNI o NIE) o de empresa. */
export const isTaxId = (text: string) => /^[0-9A-Z]\d{7}[0-9A-Z]$/.test(cleanTaxId(text));

export type Acceptance = {
  company: string; tax_id: string; address: string; signer: string; signer_id: string; signer_role: string;
  contact_email: string; account_email: string; accepted_at: string;
};

/** «28/12/2026, 10:05», en la zona horaria del centro. */
export const signedAt = (time: string, timeZone: string) =>
  new Date(time).toLocaleString('es-ES', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Quién aceptó, para enseñarlo y para la copia. */
export const acceptanceRows = (a: Acceptance, timeZone: string): [string, string][] => [
  ['Centro', a.company], ['NIF', a.tax_id], ['Domicilio', a.address],
  ['Aceptado por', `${a.signer}, ${a.signer_role}`], ['DNI o NIE', a.signer_id],
  ['Correo para asuntos de datos', a.contact_email], ['Cuenta usada', a.account_email],
  ['Fecha y hora', `${signedAt(a.accepted_at, timeZone)} (${timeZone})`],
];

/** La copia que se guarda el centro: el texto que aceptó y quién lo hizo. */
export function contractCopy(body: string, contractId: string, a: Acceptance, timeZone: string): string {
  const plain = parseContract(body).map(({ kind, spans }) => {
    const text = spans.map((s) => s.text).join('');
    return kind === 'title' ? text.toUpperCase() : kind === 'item' ? `- ${text}` : text;
  });
  return [
    ...plain, 'ACEPTACIÓN EN LA APP',
    [...acceptanceRows(a, timeZone), ['Identificador del texto', contractId]].map(([name, value]) => `${name}: ${value}`).join('\n'),
  ].join('\n\n') + '\n';
}
