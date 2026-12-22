import assert from 'node:assert/strict';
import { test } from 'node:test';

import { strToU8, zipSync } from 'fflate';

import { countPlans, guessMapping, readDate, readMembers, samePlan, toSheet } from './members.ts';
import { readFile, readText } from './table.ts';

const read = (table: string[][]) => {
  const sheet = toSheet(table);
  return readMembers(sheet, guessMapping(sheet));
};
const latin1 = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

test('un CSV de Excel en español: punto y coma, comillas y Latin-1', () => {
  const csv = 'Nombre;Apellidos;Email;Teléfono;Tarifa;Fecha fin;Pagado\r\n'
    + 'Begoña;"Núñez; Ruiz";BEGO@demo.test;600 111 222;"3 días ""tarde""";31/01/2027;No\r\n';
  const expected = [{
    email: 'bego@demo.test', full_name: 'Begoña Núñez; Ruiz', phone: '600 111 222', plan: '3 días "tarde"',
    ends_on: '2027-01-31', credits: null, paid: false,
  }];
  assert.deepEqual(read(readFile(latin1(csv))).members, expected);
  assert.deepEqual(read(readFile(strToU8(`\uFEFF${csv}`))).members, expected, 'también en UTF-8 con marca');
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...csv.replaceAll(';', '\t').replace('Núñez\t', 'Núñez;')].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]);
  assert.deepEqual(read(readFile(utf16)).members, expected, 'y en el «texto Unicode» de Excel');
});

test('celdas copiadas y pegadas, con y sin títulos', () => {
  const pasted = 'Atleta\tCorreo\tBono\tClases restantes\nIván Soler\tivan@demo.test\tBono 10\t4\n';
  assert.deepEqual(read(readText(pasted)).members[0],
    { email: 'ivan@demo.test', full_name: 'Iván Soler', phone: null, plan: 'Bono 10', ends_on: null, credits: 4, paid: true });
  const bare = toSheet(readText('Iván Soler\tivan@demo.test'));
  assert.deepEqual(bare.columns, ['Columna 1', 'Columna 2']);
  assert.equal(guessMapping(bare).email, 1);
  assert.equal(bare.rows.length, 1);
});

test('una web que llama .xls a una tabla HTML', () => {
  const html = '<html><body><table><tr><th>Nombre</th><th>E-mail</th></tr>'
    + '<tr><td>Bego&ntilde;a &amp; <b>&#193;lex</b></td><td><a href="mailto:x">bego@demo.test</a></td></tr></table></body></html>';
  assert.deepEqual(read(readFile(strToU8(html))).members.map((m) => [m.full_name, m.email]), [['Begoña & Álex', 'bego@demo.test']]);
});

const xlsx = (sheet: string, prefix = '') => zipSync({
  'xl/workbook.xml': strToU8('<workbook xmlns:r="r"><sheets><sheet name="Socios" sheetId="1" r:id="rId7"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="styles.xml"/><Relationship Target="/xl/worksheets/hoja.xml" Id="rId7"/></Relationships>'),
  'xl/sharedStrings.xml': strToU8('<sst><si><t>Nombre</t></si><si><t>Email</t></si><si><r><t>Ana </t></r><r><t xml:space="preserve">Gil &amp; Cía</t></r></si><si/></sst>'),
  'xl/worksheets/hoja.xml': strToU8(sheet.replaceAll('<', `<${prefix}`).replaceAll(`<${prefix}/`, `</${prefix}`)),
});

test('un Excel: textos compartidos, huecos, números y fechas', () => {
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c>'
    + '<c r="D1" t="inlineStr"><is><t>Caduca</t></is></c><c r="E1" t="str"><v>Móvil</v></c></row><row r="2"></row>'
    + '<row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" t="str"><v>ana@demo.test</v></c><c r="C3" s="1"/>'
    + '<c r="D3" s="2"><v>46387</v></c><c r="E3"><v>6.00123456E8</v></c></row></sheetData></worksheet>';
  for (const prefix of ['', 'x:']) {
    assert.deepEqual(read(readFile(xlsx(sheet, prefix))).members, [{
      email: 'ana@demo.test', full_name: 'Ana Gil & Cía', phone: '600123456', plan: null, ends_on: '2026-12-31', credits: null, paid: true,
    }]);
  }
});

test('lo que no se puede leer lo dice', () => {
  assert.throws(() => readFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), /old_excel/);
  assert.throws(() => readFile(strToU8('PK esto no es un zip')), /unreadable_file/);
  assert.throws(() => readFile(zipSync({ 'word/document.xml': strToU8('<a/>') })), /unreadable_file/);
  assert.throws(() => readFile(new Uint8Array(5_000_001)), /file_too_big/);
  assert.throws(() => readText(' \n;;\n'), /empty_file/);
});

test('reconoce las columnas por el título y por lo que contienen', () => {
  const sheet = toSheet([
    ['Listado de atletas'],
    ['Id', 'Nombre completo', 'Correo electrónico', 'Fecha alta', 'Plan', 'Precio plan', 'Próximo pago', 'Forma de pago', 'Estado'],
    ['1', 'Ana Gil', 'ana@demo.test', '01/02/2024', 'Ilimitada', '75', '05/01/2027', 'Tarjeta', 'Activo'],
    ['2', 'Leo Paz', 'leo@demo.test', '01/02/2024', 'Ilimitada', '75', '', 'Efectivo', 'Baja'],
  ]);
  const { paid, credits, phone, ...found } = guessMapping(sheet);
  assert.deepEqual(found, { name: 1, email: 2, plan: 4, ends: 6, active: 8, surname: null });
  assert.deepEqual([paid, credits, phone], [null, null, null], '«Forma de pago» no dice si está pagada');
  const { members, skipped } = readMembers(sheet, guessMapping(sheet));
  assert.deepEqual(members.map((m) => [m.full_name, m.ends_on]), [['Ana Gil', '2027-01-05']]);
  assert.deepEqual(skipped, [{ who: 'Leo Paz', why: 'inactive' }]);
});

test('aparta a quien no se puede importar', () => {
  const { members, skipped } = read([
    ['Nombre', 'Email'], ['Ana', 'ana@demo.test'], ['Hija de Ana', 'ANA@demo.test'], ['Leo', ''], ['Eva', 'eva@demo'], ['', 'sin.nombre@demo.test'],
  ]);
  assert.deepEqual(members.map((m) => m.full_name), ['Ana', 'sin.nombre']);
  assert.deepEqual(skipped.map((s) => `${s.who} ${s.why}`), ['Hija de Ana repeated', 'Leo no_email', 'Eva no_email']);
});

test('fechas de una hoja de cálculo', () => {
  assert.equal(readDate('31/12/2026 0:00:00'), '2026-12-31');
  assert.equal(readDate('1-2-27'), '2027-02-01');
  assert.equal(readDate('2026-12-31T00:00:00Z'), '2026-12-31');
  assert.equal(readDate('46387.5'), '2026-12-31');
  assert.equal(readDate('12/31/2026'), null);
  assert.equal(readDate(''), null);
});

test('agrupa las tarifas del archivo', () => {
  const { members } = read([['Email', 'Tarifa'], ['a@demo.test', 'Libre'], ['b@demo.test', 'Bono'], ['c@demo.test', 'Libre'], ['d@demo.test', '']]);
  assert.deepEqual(countPlans(members), [{ name: 'Libre', count: 2 }, { name: 'Bono', count: 1 }]);
  assert.ok(samePlan('3 Días por semana', '3 dias  por semana'));
});
