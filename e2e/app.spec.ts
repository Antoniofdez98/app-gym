/**
 * Recorridos principales en el navegador. Hacen falta `npx supabase start` y la web compilada
 * contra él (`npm run build:web`). Se pueden repetir sin volver a los datos iniciales.
 */
import { createServer } from 'node:http';

import { expect, test, type Page } from '@playwright/test';

const MAIL = 'http://127.0.0.1:54324/api/v1';
const unique = () => `${Date.now()}`.slice(-7);

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).last();
/** Los días de «Clases», semana a semana. Solo salen al haber entrado. */
const week = (page: Page) => page.getByRole('radiogroup', { name: 'Día' }).filter({ visible: true }).first();
/** El primer día con clases después de hoy: el fin de semana puede estar en la semana siguiente. */
async function openTomorrow(page: Page) {
  await expect(week(page)).toBeVisible();
  const tomorrow = week(page).getByRole('radio', { name: 'Mañana' });
  if (await tomorrow.isVisible()) await tomorrow.click();
  else await button(page, 'Semana siguiente').click(); // el lunes
}
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true }).filter({ visible: true }).last();

async function signIn(page: Page, email: string, password = 'demo1234') {
  await field(page, 'Correo').fill(email);
  await field(page, 'Contraseña').fill(password);
  await button(page, 'Entrar').click();
  // Están en dos centros: antes de entrar eligen en cuál.
  if (/^(atleta|coach)@/.test(email)) await button(page, /^Box Demo/).click();
}

/** El enlace del último correo a esa dirección con ese asunto. */
async function mailLink(page: Page, to: string, subject: string) {
  let link = '';
  await expect(async () => {
    const found = await (await page.request.get(`${MAIL}/search`, { params: { query: `to:${to} subject:"${subject}"` } })).json();
    const mail = await (await page.request.get(`${MAIL}/message/${found.messages[0].ID}`)).json();
    link = mail.HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
  }).toPass();
  return link;
}

/** Un Resend de mentira en la dirección de `supabase/tests/stripe.env`. Devuelve lo que ha recibido. */
async function fakeResend() {
  const mails: { to: string[]; html: string }[] = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (part) => { body += part; });
    request.on('end', () => { mails.push(JSON.parse(body)); response.end('{}'); });
  });
  await new Promise<void>((done) => server.listen(4243, '0.0.0.0', done));
  return { mails, close: () => new Promise((done) => server.close(done)) };
}

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) problems.push(message.text());
  });
});
test.afterEach(() => expect(problems).toEqual([]));

test('una atleta reserva y cancela', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await openTomorrow(page);
  const book = page.getByRole('button', { name: /^Reservar: / }).first();
  const name = (await book.getAttribute('aria-label'))!.replace('Reservar: ', '');
  await book.click();
  await button(page, `Cancelar: ${name}`).click();
  await expect(button(page, `Reservar: ${name}`)).toBeVisible();
});

test('reservar y cancelar se ven sin esperar a que se recargue la app', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await openTomorrow(page);
  const book = page.getByRole('button', { name: /^Reservar: / }).first();
  const name = (await book.getAttribute('aria-label'))!.replace('Reservar: ', '');
  // Las recargas de después se quedan paradas hasta que se sueltan.
  const hold = async (act: () => Promise<void>, seen: string) => {
    let release = () => {};
    const held = new Promise<void>((done) => { release = done; });
    await page.route('**/rest/v1/rpc/get_sessions', async (route) => { await held; await route.continue().catch(() => {}); });
    await act();
    await expect(button(page, seen)).toBeVisible();
    release();
    await page.unroute('**/rest/v1/rpc/get_sessions');
  };
  await hold(() => book.click(), `Cancelar: ${name}`);
  await expect(button(page, `Cancelar: ${name}`)).toBeEnabled();
  await hold(() => button(page, `Cancelar: ${name}`).click(), `Reservar: ${name}`);
});

test('al volver a abrir la app se ve lo último, sin esperar al servidor', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await openTomorrow(page);
  const first = page.getByRole('button', { name: /^(Reservar|Cancelar): / }).first();
  const label = await first.getAttribute('aria-label');
  // Ni los datos ni la cuenta llegan ya: lo que se vea sale de lo guardado en el dispositivo.
  await page.route('**/rest/v1/**', (route) => route.abort());
  await page.reload();
  await openTomorrow(page);
  await expect(page.getByRole('button', { name: label!, exact: true }).first()).toBeVisible();

  // Con la sesión caducada y sin poder renovarla tampoco se queda en blanco ni echa a la pantalla de entrar.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!;
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), expires_at: Math.floor(Date.now() / 1000) - 60 }));
  });
  await page.route('**/auth/v1/token**', (route) => route.abort());
  await page.reload();
  await openTomorrow(page);
  await expect(page.getByRole('button', { name: label!, exact: true }).first()).toBeVisible();

  // Vuelve la conexión: la sesión se renueva y los datos llegan otra vez.
  await page.unroute('**/auth/v1/token**');
  await page.unroute('**/rest/v1/**');
  const fresh = page.waitForResponse((response) => response.url().includes('/rest/v1/rpc/get_sessions') && response.ok());
  await page.reload();
  await openTomorrow(page);
  await fresh;

  // Al cerrar sesión no queda nada guardado.
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await button(page, 'Cerrar sesión').click();
  await expect(field(page, 'Contraseña')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('saved-queries'))).toBeNull();
});

test('la web se abre aunque el navegador no deje guardar nada', async ({ page }) => {
  // Con las cookies bloqueadas del todo, tocar `localStorage` da un error.
  await page.addInitScript(() => {
    const denied = { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } };
    Object.defineProperty(window, 'localStorage', denied);
    Object.defineProperty(window, 'sessionStorage', denied);
  });
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await openTomorrow(page);
  await expect(page.getByRole('button', { name: /^(Reservar|Cancelar): / }).first()).toBeVisible();
});

test('una entrenadora no ve correos y apunta a un socio', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'coach@demo.test');
  await openTomorrow(page);
  await page.getByRole('link', { name: /Open Box/ }).first().click();
  await button(page, /^Apuntar a un socio/).click();
  // Sin buscar ya sale la lista, por partes.
  await button(page, 'Ver más socios').click();
  await expect(button(page, 'Apuntar a Vera Campos')).toBeVisible();
  await field(page, 'Buscar por nombre').fill('lucia atl');
  await expect(button(page, 'Apuntar a Vera Campos')).toHaveCount(0);
  await button(page, 'Apuntar a Lucía Atleta').click();
  await expect(button(page, 'Quitar a Lucía Atleta')).toBeVisible();
  await expect(page.getByText('atleta@demo.test')).toHaveCount(0);
  await button(page, 'Quitar a Lucía Atleta').click();
  await button(page, 'Quitar').click(); // la confirmación
  await expect(button(page, 'Quitar a Lucía Atleta')).toHaveCount(0);
});

test('un planning que gusta se guarda y sirve para publicar un WOD', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'coach@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/planning');
  await button(page, 'Generar planning').click();
  await button(page, 'Guardar este planning').click();
  await expect(button(page, 'Quitar de guardados')).toBeVisible();
  await page.goto('/planning');
  await expect(page.getByRole('heading', { name: 'Guardados' })).toBeVisible();
  await page.goto('/manage/wod');
  await button(page, /^Usar un planning guardado/).click();
  await button(page, /^Usar /).click();
  await expect(field(page, 'Título')).not.toHaveValue('');
  await expect(field(page, 'Entrenamiento')).toHaveValue(/min\)/);
});

test('«Por atender» junta a varios en una fila que abre su lista', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  const people = ['Ana', 'Berta', 'Carla', 'Diego'].map((full_name, i) => ({
    kind: 'unpaid', profile_id: `00000000-0000-4000-9000-00000000000${i}`, full_name, ends_on: null,
  }));
  await page.route('**/rest/v1/rpc/get_pending_tasks*', (route) => (route.request().method() === 'OPTIONS' ? route.continue()
    : route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: people })));
  await page.goto('/manage');
  // Esta fila llega aparte y empuja a las de debajo: sin esperarla, a veces se pulsa otra.
  await expect(page.getByRole('link', { name: /dejando de venir/ })).toBeVisible();
  await page.getByRole('link', { name: '4 socios tienen pagos pendientes Ana, Berta, Carla y 1 más' }).click();
  await expect(page.getByRole('heading', { name: '4 socios' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Diego' })).toBeVisible();
});

test('sin cobros puestos en marcha, se explica en vez de dar error', async ({ page }) => {
  await page.route('**/functions/v1/payments', (route) => (route.request().method() === 'OPTIONS' ? route.continue()
    : route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'NOT_FOUND', message: 'Requested function was not found' } })));
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/payments');
  await expect(page.getByText(/todavía no está disponible/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('«Volver» solo se pulsa en el texto', async ({ page }) => {
  await page.goto('/forgot');
  const back = (await button(page, 'Volver').boundingBox())!;
  expect(back.width).toBeLessThan(140);
  await page.mouse.click(back.x - 40, back.y + back.height / 2);
  await expect(page).toHaveURL(/\/forgot/);
});

test('quien administra busca a un socio y lo encuentra', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/members');
  await field(page, 'Buscar por nombre o correo').fill('NEREA');
  await expect(page.getByText('Iván Soler')).toHaveCount(0);
  await page.getByText('Nerea Vidal').click();
  await expect(page.getByText('socio2@demo.test')).toBeVisible();
});

test('quien administra ve quién deja de venir y apunta que le ha escrito', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/inactive');
  await expect(page.getByText('Vera Campos')).toBeVisible();
  await expect(page.getByText('Lucía Atleta')).toHaveCount(0);
  await button(page, 'Hecho: ya he contactado con Celia Ramos').click();
  await button(page, '2 semanas: Celia Ramos').click();
  await expect(page.getByText('Celia Ramos')).toHaveCount(0);
  await page.getByRole('radio', { name: /^Contactados/ }).click();
  await expect(page.getByText(/Aún no ha vuelto/)).toBeVisible();
  await button(page, 'Quitar de contactados a Celia Ramos').click();
  await expect(page.getByText('Celia Ramos')).toHaveCount(0);
});

test('quien espera el alta llega a la pantalla de espera', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'pendiente@demo.test');
  await expect(page.getByText('Falta que el centro te dé de alta')).toBeVisible();
});

test('quien está en varios centros elige al entrar en cuál', async ({ page }) => {
  await page.goto('/');
  await field(page, 'Correo').fill('atleta@demo.test');
  await field(page, 'Contraseña').fill('demo1234');
  await button(page, 'Entrar').click();
  await expect(page.getByRole('heading', { name: '¿En qué centro entras?' })).toBeVisible();
  await button(page, /^Norte Training/).click();
  await page.getByRole('tab', { name: /Perfil/ }).click();
  const norte = page.getByRole('radio', { name: 'Norte Training' }).filter({ visible: true });
  await expect(norte).toBeChecked();
  // Recargar no vuelve a preguntar.
  await page.reload();
  await expect(norte).toBeChecked();
  // Desde el logo también se cambia.
  await page.getByRole('tab', { name: /Clases/ }).click();
  await button(page, 'Cambiar de centro. Estás en Norte Training').click();
  await page.getByRole('radiogroup', { name: 'Cambiar de centro' }).getByRole('radio', { name: /^Box Demo/ }).click();
  await expect(button(page, 'Cambiar de centro. Estás en Box Demo')).toBeVisible();
  // Abrir la app otra vez sí, y al elegir se llega a la pantalla que se pedía.
  const again = await page.context().newPage();
  await again.goto('/profile');
  await button(again, /^Box Demo/).click();
  await expect(again.getByRole('radio', { name: 'Box Demo' }).filter({ visible: true })).toBeChecked();
});

test('la invitación de un box: cuenta nueva, correo y administración', async ({ page, browser }) => {
  const email = `ana${unique()}@demo.test`;
  await page.goto('/');
  await signIn(page, 'plataforma@demo.test');
  await button(page, 'Gestionar los centros').click();
  await button(page, /^Nuevo centro/).click();
  await field(page, 'Nombre').fill(`Box ${unique()}`);
  await page.getByRole('radio', { name: 'Estudio de barre, pilates o yoga' }).filter({ visible: true }).click();
  await field(page, 'Correo de quien lo administrará').fill(email);
  const resend = await fakeResend();
  await button(page, 'Crear centro').click();
  await expect(page.getByText(`Invitación enviada a ${email}`)).toBeVisible();
  await resend.close();
  await expect(button(page, 'Copiar enlace')).toBeVisible();
  expect(resend.mails.map((mail) => mail.to)).toEqual([[email]]);
  const link = resend.mails[0].html.match(/href="([^"]+)"/)![1];

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(link);
  await button(guest, 'Crear mi cuenta').click();
  await field(guest, 'Nombre y apellidos').fill('Ana Nueva');
  await field(guest, 'Contraseña').fill('una-clave-larga');
  await button(guest, 'Crear cuenta').click();
  await expect(guest.getByText('Revisa tu correo')).toBeVisible();
  await guest.goto(await mailLink(guest, email, 'Confirma tu cuenta'));
  await button(guest, 'Continuar').click();
  await field(guest, 'Contraseña').fill('una-clave-larga'); // la misma de antes
  await button(guest, 'Guardar contraseña').click();
  // Las normas de uso no se pueden saltar, y solo se piden una vez.
  await expect(guest.getByRole('heading', { name: 'Normas de uso' })).toBeVisible();
  await guest.goto('/manage');
  await expect(guest.getByRole('heading', { name: 'Normas de uso' })).toBeVisible();
  await button(guest, 'Aceptar y entrar').click();
  await expect(guest.getByText('Gestión').first()).toBeVisible();
  await guest.reload();
  await expect(guest.getByText('Gestión').first()).toBeVisible();

  // El box está vacío: la guía dice por dónde empezar y va marcando lo hecho.
  await expect(guest.getByText('0 de 4 pasos hechos', { exact: false })).toBeVisible();
  await guest.getByRole('link', { name: /Crea tus actividades/ }).click();
  // Las de un estudio, ya hechas, y «Otra» para la que no esté.
  const activity = (name: string) => guest.getByRole('checkbox', { name, exact: true }).filter({ visible: true });
  await activity('Barre').click();
  await activity('Otra').click();
  await field(guest, 'Nombre de la actividad').fill('Yoga aéreo');
  await button(guest, 'Añadir 2 actividades').click();
  await guest.getByRole('radio', { name: 'Yoga aéreo' }).filter({ visible: true }).click();
  // Las horas salen solas según el tramo y la duración; se marcan de una vez y se quita la que sobra.
  await field(guest, 'Duración (min)').fill('30');
  await field(guest, 'Primera clase').fill('18:00');
  await field(guest, 'Última clase').fill('19:30');
  await button(guest, 'Marcar las 4 horas').click();
  await activity('19:00').click();
  await field(guest, 'Otra hora').fill('9:15');
  await button(guest, 'Añadir hora').click();
  await expect(activity('09:15')).toBeChecked();
  await button(guest, 'Añadir 4 clases al horario').click();
  await expect(guest.getByText('Clases añadidas al horario')).toBeVisible();
  // Al crear una clase también se escribe una actividad que no estaba.
  await guest.goto('/manage/new-class');
  await guest.getByRole('radio', { name: 'Otra', exact: true }).filter({ visible: true }).click();
  await field(guest, 'Qué actividad es').fill('Danza');
  await field(guest, 'Hora').fill('23:59');
  await button(guest, 'Crear clase').click();
  await expect(guest).toHaveURL(/\/class\//);
  await expect(guest.getByText('Danza', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  // Un estudio no lleva WOD ni marcas.
  await guest.goto('/wods');
  await expect(guest.getByRole('heading', { name: 'Sesión' })).toBeVisible();
  await expect(guest.getByText('Mis marcas')).toHaveCount(0);
  await guest.goto('/manage');
  await expect(guest.getByText('2 de 4 pasos hechos', { exact: false })).toBeVisible();
  await guest.getByRole('link', { name: /Invita a tus socios/ }).click();
  await expect(guest.getByText(/\/join\/box-/)).toBeVisible();
  await expect(button(guest, 'Enviar por WhatsApp')).toBeVisible();
});

test('quien administra invita a una persona, que entra sin que la acepten', async ({ page, browser }) => {
  const email = `leo${unique()}@demo.test`;
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/members');
  await button(page, /^Invitar a una persona/).click();
  await field(page, 'Correo de la persona').fill(email);
  await page.getByRole('radiogroup', { name: 'Tarifa al entrar' }).getByRole('radio').nth(1).click();
  // Sin servicio de correo: la invitación vale igual y queda el enlace.
  await button(page, 'Enviar invitación').click();
  await expect(page.getByText(`Envía tú este enlace a ${email}`)).toBeVisible();
  const link = (await page.getByText(/^http.*\/invite\//).first().innerText()).trim();
  await expect(button(page, 'Enviar por correo')).toBeVisible();
  await expect(button(page, `Retirar la invitación a ${email}`)).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(link);
  await expect(guest.getByRole('heading', { name: 'Únete a Box Demo' })).toBeVisible();
  await button(guest, 'Crear mi cuenta').click();
  await field(guest, 'Nombre y apellidos').fill('Leo Invitado');
  await field(guest, 'Contraseña').fill('una-clave-larga');
  await button(guest, 'Crear cuenta').click();
  await guest.goto(await mailLink(guest, email, 'Confirma tu cuenta'));
  await button(guest, 'Continuar').click();
  await field(guest, 'Contraseña').fill('una-clave-larga');
  await button(guest, 'Guardar contraseña').click();
  await button(guest, 'Aceptar y entrar').click();
  await expect(week(guest)).toBeVisible();
  await openTomorrow(guest);
  await guest.getByRole('button', { name: /^Reservar: / }).first().click();
  await expect(guest.getByRole('button', { name: /^Cancelar: / }).first()).toBeVisible();
  // El enlace ya no sirve, y la invitación deja de salir como pendiente.
  await guest.goto(link);
  await expect(guest.getByText(/ya se ha usado o ha caducado/)).toBeVisible();
  await page.reload();
  await button(page, /^Invitar a una persona/).click();
  await field(page, 'Buscar por nombre o correo').fill(email);
  await expect(page.getByText('Leo Invitado')).toHaveCount(1);
  await expect(page.getByRole('button', { name: `Retirar la invitación a ${email}` })).toHaveCount(0);
});

test('quien se registra sin abrir su invitación la encuentra al entrar', async ({ page, browser }) => {
  const email = `eva${unique()}@demo.test`;
  await page.goto('/');
  await signIn(page, 'plataforma@demo.test');
  await button(page, 'Gestionar los centros').click();
  await button(page, /^Nuevo centro/).click();
  const gym = `Box ${unique()}`;
  await field(page, 'Nombre').fill(gym);
  await field(page, 'Correo de quien lo administrará').fill(email);
  await button(page, 'Crear centro').click();
  await expect(page.getByText(`Envía tú este enlace a ${email}`)).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto('/');
  await button(guest, 'Crear una cuenta').click();
  await field(guest, 'Nombre y apellidos').fill('Eva Despistada');
  await field(guest, 'Correo').fill(email);
  await field(guest, 'Contraseña').fill('una-clave-larga');
  await button(guest, 'Crear cuenta').click();
  await guest.goto(await mailLink(guest, email, 'Confirma tu cuenta'));
  await button(guest, 'Continuar').click();
  await field(guest, 'Contraseña').fill('una-clave-larga');
  await button(guest, 'Guardar contraseña').click();
  await expect(guest.getByRole('heading', { name: 'Te han invitado' })).toBeVisible();
  await button(guest, `Aceptar la invitación de ${gym}`).click();
  await button(guest, 'Aceptar y entrar').click();
  await expect(guest.getByText('0 de 4 pasos hechos', { exact: false })).toBeVisible();
});

test('contraseña olvidada, desde otro dispositivo y con otra cuenta abierta', async ({ page, browser }) => {
  const email = 'socio9@demo.test';
  await page.goto('/forgot');
  await field(page, 'Correo').fill(email);
  await button(page, 'Enviar enlace').click();
  await expect(page.getByText(/recibirás el enlace/)).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await other.goto('/');
  await signIn(other, 'atleta@demo.test');
  await expect(week(other)).toBeVisible();
  await other.goto(await mailLink(other, email, 'Cambia tu contraseña'));
  // Avisa antes de cambiar de cuenta.
  await expect(other.getByText(/Ahora estás dentro como atleta@demo.test/)).toBeVisible();
  await button(other, 'Continuar').click();
  await field(other, 'Contraseña nueva').fill(`clave-larga-${unique()}`);
  await button(other, 'Guardar contraseña').click();
  await expect(week(other)).toBeVisible();

  // Sin el enlace del correo hace falta la contraseña actual.
  await other.goto('/reset-password');
  await field(other, 'Contraseña actual').fill('no-es-esta');
  await field(other, 'Contraseña nueva').fill('tercera-clave-larga');
  await button(other, 'Guardar contraseña').click();
  await expect(other.getByText('La contraseña actual no es correcta.')).toBeVisible();
});

test('la apariencia elegida en Perfil se aplica y se recuerda', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await page.getByRole('link', { name: 'Perfil' }).or(page.getByRole('tab', { name: 'Perfil' })).filter({ visible: true }).first().click();
  const scheme = () => page.evaluate(() => document.documentElement.style.colorScheme);
  const option = (name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true });
  const title = page.getByRole('heading', { name: 'Apariencia' });
  await expect(title).toHaveCSS('color', 'rgb(22, 35, 63)');
  await option('Oscura').click();
  await expect(title).toHaveCSS('color', 'rgb(243, 245, 250)');
  await page.reload();
  await expect(option('Oscura')).toBeChecked();
  await expect(title).toHaveCSS('color', 'rgb(243, 245, 250)');
  expect(await scheme()).toBe('dark');
  await option('Automática').click();
  await expect(title).toHaveCSS('color', 'rgb(22, 35, 63)');
});

test('la administración pone el logo y el color de su box', async ({ page, browser }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/settings');
  const choosing = page.waitForEvent('filechooser');
  await button(page, /^(Elegir|Cambiar) logo$/).click();
  await (await choosing).setFiles('assets/images/icon.png');
  await expect(button(page, 'Quitar logo')).toBeVisible();
  await field(page, 'Código del color (opcional)').fill('#1e88e');
  await expect(page.getByText('Tiene que ser como #1E88E5.')).toBeVisible();
  await field(page, 'Código del color (opcional)').fill('#7A3FC2');
  await button(page, 'Guardar logo y color').click();
  await expect(page.getByText('Logo y color guardados')).toBeVisible();
  await expect(button(page, 'Guardar ajustes')).toHaveCSS('background-color', 'rgb(122, 63, 194)');

  // Quien abre el enlace los ve sin tener cuenta; en otro box no cambia nada.
  const visitor = await browser.newPage();
  await visitor.goto('/join/box-demo');
  await expect(visitor.locator('img[src^="data:image/png"]')).toBeAttached();
  await visitor.goto('/join/norte');
  await expect(visitor.getByText('Crea tu cuenta')).toBeVisible();
  await expect(visitor.locator('img[src^="data:image/png"]')).toHaveCount(0);
  await visitor.close();

  await button(page, 'Quitar logo').click();
  await page.getByRole('radio', { name: 'Sin color, el de la app' }).click();
  await button(page, 'Guardar logo y color').click();
  await expect(button(page, 'Guardar ajustes')).toHaveCSS('background-color', 'rgb(22, 35, 63)');
  await expect(button(page, 'Elegir logo')).toBeVisible();
});

test('una atleta pone su foto, la ven en su centro y la administración la quita', async ({ page, browser }) => {
  const photo = (p: Page) => p.locator('img[src^="data:image/jpeg"]').filter({ visible: true });
  await page.goto('/');
  await signIn(page, 'socio6@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/profile');
  const choosing = page.waitForEvent('filechooser');
  await button(page, /^(Poner|Cambiar) foto$/).click();
  await (await choosing).setFiles('public/share.png'); // apaisada: se recorta
  await expect(page.getByText('Foto guardada')).toBeVisible();
  await expect(photo(page).first()).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await admin.goto('/');
  await signIn(admin, 'admin@demo.test');
  await expect(week(admin)).toBeVisible();
  await admin.goto('/manage/members');
  await field(admin, 'Buscar por nombre o correo').fill('socio6@demo.test');
  const row = admin.getByRole('link', { name: /Claudia Rey/ }).filter({ visible: true });
  await expect(row.locator('img[src^="data:image/jpeg"]')).toHaveCount(1);
  await row.click();
  await button(admin, /^Rol y acceso/).click();
  await button(admin, 'Quitar su foto').click();
  await button(admin, 'Quitar foto').click(); // la confirmación
  await expect(admin.getByText('Foto quitada')).toBeVisible();
  await admin.context().close();

  await page.reload();
  await expect(button(page, 'Poner foto')).toBeVisible();
  await expect(photo(page)).toHaveCount(0);
});

test('la foto es la misma en todos los centros de una persona', async ({ page }) => {
  const photo = page.locator('img[src^="data:image/jpeg"]').filter({ visible: true });
  await page.goto('/');
  await signIn(page, 'atleta@demo.test'); // entra en Box Demo
  await expect(week(page)).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByText('La verá la gente de todos tus centros.')).toBeVisible();
  const choosing = page.waitForEvent('filechooser');
  await button(page, 'Poner foto').click();
  await (await choosing).setFiles('public/share.png');
  await expect(page.getByText('Foto guardada')).toBeVisible();
  await page.getByRole('radio', { name: 'Norte Training' }).filter({ visible: true }).click();
  await expect(page.getByRole('radio', { name: 'Norte Training' }).filter({ visible: true })).toBeChecked();
  await expect(photo.first()).toBeVisible();
  // Y se quita de los dos.
  await button(page, 'Quitar foto').click();
  await button(page, 'Quitar foto').click(); // la confirmación
  await expect(page.getByText('Foto quitada')).toBeVisible();
  await page.getByRole('radio', { name: 'Box Demo' }).filter({ visible: true }).click();
  await expect(button(page, 'Poner foto')).toBeVisible();
});

test('un socio denuncia a otro y la administración lo revisa', async ({ page, browser }) => {
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await openTomorrow(page);
  await page.locator('a[href^="/class/"]').filter({ hasText: 'WOD', visible: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Quién va' })).toBeVisible();
  await page.getByRole('link', { name: 'Denunciar', exact: true }).filter({ visible: true }).click();
  await expect(button(page, 'Enviar denuncia')).toBeDisabled();
  await page.getByRole('radiogroup', { name: 'Qué denuncias' }).getByRole('radio').first().click();
  await page.getByRole('radio', { name: 'Es ofensivo o de odio' }).click();
  await field(page, 'Cuéntalo (opcional)').fill('Su foto');
  await button(page, 'Enviar denuncia').click();
  await expect(page.getByText('Denuncia enviada')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quién va' })).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await admin.goto('/');
  await signIn(admin, 'admin@demo.test');
  await expect(week(admin)).toBeVisible();
  await admin.goto('/manage');
  await admin.getByRole('link', { name: /denuncia por revisar/ }).click();
  await expect(admin.getByText('Su foto', { exact: true })).toBeVisible();
  await expect(admin.getByText(/Lucía/)).toHaveCount(0); // no se dice quién denuncia
  await button(admin, /^Marcar como revisada/).click();
  await expect(admin.getByText('No hay ninguna por revisar.')).toBeVisible();
  await admin.context().close();
});

test('lo que se denuncia del centro lo revisa la plataforma', async ({ page, browser }) => {
  await page.goto('/');
  await signIn(page, 'socio5@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Denunciar un contenido' }).click();
  const details = `El logo ${unique()}`;
  await field(page, '¿Qué has visto y dónde?').fill(details);
  await page.getByRole('radio', { name: 'Otro motivo' }).click();
  await button(page, 'Enviar denuncia').click();
  await expect(page.getByText('Denuncia enviada')).toBeVisible();

  const platform = await (await browser.newContext()).newPage();
  await platform.goto('/');
  await signIn(platform, 'plataforma@demo.test');
  await expect(platform.getByText(/denuncias? por revisar/).first()).toBeVisible();
  await platform.goto('/platform');
  await expect(platform.getByText(`Quien denuncia dice: ${details}`)).toBeVisible();
  await button(platform, 'Marcar como revisada la denuncia de Box Demo').click();
  await expect(platform.getByText(`Quien denuncia dice: ${details}`)).toHaveCount(0);
  await platform.context().close();
});

test('cada persona elige qué avisos recibe', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'socio5@demo.test');
  await page.getByRole('link', { name: 'Perfil' }).or(page.getByRole('tab', { name: 'Perfil' })).filter({ visible: true }).first().click();
  const open = () => button(page, /^Avisos en el móvil/).click(); // en la web están plegados
  await open();
  const reminder = page.getByRole('checkbox', { name: 'Recordatorio de clase' }).filter({ visible: true });
  await expect(page.getByRole('checkbox', { name: 'Altas por aceptar' })).toHaveCount(0); // solo administración
  for (const checked of [false, true]) {
    await reminder.click();
    await expect(reminder).toBeChecked({ checked });
    await page.waitForLoadState('networkidle');
    await page.reload();
    await open();
    await expect(reminder).toBeChecked({ checked });
  }
});

test('el box importa a sus socios y quien se registra entra con su tarifa', async ({ page, browser }) => {
  const id = unique();
  const email = `eva${id}@demo.test`;
  const year = new Date().getFullYear() + 1;
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/members');
  await button(page, 'Importar socios de otro programa').click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Elegir archivo').click();
  await (await chooser).setFiles({
    name: 'atletas.csv', mimeType: 'text/csv',
    buffer: Buffer.from(`Nombre;Apellidos;Email;Tarifa;Fecha fin;Estado\nEva;Núñez ${id};${email};Libre total;31/12/${year};Activo\nLeo;Paz;leo@demo.test;Bono;;Baja\n`, 'latin1'),
  });
  await expect(page.getByText('1 persona para importar')).toBeVisible();
  await expect(page.getByText('1 fila no se importa')).toBeVisible();
  await expect(page.getByText('Falta elegir las tarifas')).toBeVisible(); // «Libre total» no existe en el box
  await page.getByRole('radio', { name: 'Ilimitada' }).click();
  await button(page, 'Importar 1 persona').click();
  await expect(page.getByText(/1 persona entrará en cuanto se registre/)).toBeVisible();
  await expect(page.getByText(`Eva Núñez ${id}`)).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto('/join/box-demo');
  await field(guest, 'Nombre y apellidos').fill('Eva Gilipollas');
  await field(guest, 'Correo').fill(email);
  await field(guest, 'Contraseña').fill('una-clave-larga');
  await button(guest, 'Crear cuenta').click();
  await expect(guest.getByText(/alguna palabra que no se permite/)).toBeVisible();
  await field(guest, 'Nombre y apellidos').fill('Eva Núñez');
  await button(guest, 'Crear cuenta').click();
  await expect(guest.getByText('Revisa tu correo')).toBeVisible();
  await guest.goto(await mailLink(guest, email, 'Confirma tu cuenta'));
  await button(guest, 'Continuar').click();
  await field(guest, 'Contraseña').fill('una-clave-larga'); // la misma de antes
  await button(guest, 'Guardar contraseña').click();
  await button(guest, 'Aceptar y entrar').click();
  await expect(week(guest)).toBeVisible(); // sin que nadie acepte el alta
  await guest.goto('/profile');
  await expect(guest.getByText('Ilimitada').first()).toBeVisible();

  await page.reload();
  await expect(button(page, 'Elegir archivo')).toBeVisible();
  await expect(page.getByText(`Eva Núñez ${id}`)).toHaveCount(0);
});

test('el box crea una tarifa de clases al mes sin open box', async ({ page }) => {
  const name = `Doce ${unique()}`;
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/plans');
  await button(page, /^Nueva tarifa/).click();
  await field(page, 'Nombre').fill(name);
  await field(page, 'Precio (€)').fill('65');
  await field(page, 'Clases al mes').fill('12');
  await page.getByRole('radio', { name: 'Solo algunas' }).filter({ visible: true }).first().click();
  await page.getByRole('checkbox', { name: 'Open Box' }).filter({ visible: true }).first().click();
  await button(page, 'Crear tarifa').click();
  await expect(page.getByText(name).first()).toBeVisible();
  await expect(page.getByText('12 clases al mes, mes natural. Incluye Gimnásticos, Halterofilia y WOD').first()).toBeVisible();
  await button(page, `Retirar ${name}`).click();
  await button(page, 'Retirar').click();
  await expect(button(page, `Retirar ${name}`)).toHaveCount(0);
});

test('la administración publica un aviso y cada socio lo oculta', async ({ page, browser }) => {
  const title = `Festivo ${unique()}`;
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/news');
  await field(page, 'Título').fill(title);
  await button(page, 'Publicar').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByText('Aviso publicado')).toBeVisible();

  const athlete = await (await browser.newContext()).newPage();
  await athlete.goto('/');
  await signIn(athlete, 'atleta@demo.test');
  await button(athlete, `Ocultar: ${title}`).click();
  await expect(athlete.getByText(title)).toHaveCount(0);
  await athlete.reload();
  await expect(week(athlete)).toBeVisible();
  await expect(athlete.getByText(title)).toHaveCount(0);

  await button(page, `Borrar: ${title}`).click();
  await button(page, 'Borrar').click();
  await expect(page.getByText(title)).toHaveCount(0);
});

test('la administración renueva las tarifas que acaban', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/manage/renew');
  const bruno = page.getByRole('checkbox', { name: /^Bruno Ferrer/ });
  // Al repetir las pruebas sin volver a los datos iniciales, ya está renovado: salen los demás, o nadie.
  await expect(page.getByRole('checkbox').or(page.getByText('No hay ninguna mensualidad que renovar ahora.')).first()).toBeVisible();
  if (!(await bruno.count())) return;
  await expect(bruno).toBeChecked();
  await button(page, 'Quitar todos: Están acabando').click();
  await expect(page.getByText('Falta marcar a alguien')).toBeVisible();
  await bruno.click();
  await button(page, 'Renovar 1 tarifa (75 €)').click();
  await button(page, 'Renovar').click();
  await expect(page.getByText('1 tarifa renovada')).toBeVisible();
  await expect(bruno).toHaveCount(0);
});

test('una atleta apunta el resultado del WOD, lo cambia y lo borra', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/wod/00000000-0000-4000-d000-000000000001');
  await field(page, 'Minutos').fill('8');
  await field(page, 'Segundos').fill('75');
  await expect(page.getByText('De 0 a 59')).toBeVisible();
  await field(page, 'Segundos').fill('5');
  await button(page, 'Guardar resultado').click();
  await expect(page.getByText('Resultado guardado')).toBeVisible();
  await expect(page.getByText('8:05').first()).toBeVisible();
  await button(page, 'Cambiar tu resultado').click();
  await expect(field(page, 'Segundos')).toHaveValue('05');
  await field(page, 'Minutos').fill('7');
  await button(page, 'Guardar resultado').click();
  await expect(page.getByText('7:05').first()).toBeVisible();
  await button(page, 'Borrar tu resultado').click();
  await button(page, 'Borrar').click(); // la confirmación
  await expect(page.getByText('Apunta tu resultado')).toBeVisible();
});

test('una atleta apunta una marca y la borra', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/wods?view=records');
  await field(page, 'Buscar').fill('peso muerto sumo');
  await page.getByRole('link', { name: /Peso muerto sumo/ }).click();
  const save = async (kg: string) => {
    await field(page, 'Peso (kg)').fill(kg);
    await button(page, 'Guardar marca').click();
  };
  await save('90');
  await expect(page.getByText('Marca guardada')).toBeVisible();
  await expect(button(page, /^Borrar 90 kg/)).toBeVisible();
  await save('95,5');
  await expect(page.getByText('¡Nueva mejor marca!')).toBeVisible();
  for (const kg of ['95,5', '90']) {
    await button(page, new RegExp(`^Borrar ${kg} kg`)).click();
    await button(page, 'Borrar').click();
    await expect(page.getByRole('button', { name: new RegExp(`^Borrar ${kg} kg`) })).toHaveCount(0);
  }
  await expect(page.getByText('Aún no tienes ninguna marca aquí.')).toBeVisible();
});

test('el cronómetro cuenta, suena, se pausa y acaba', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'atleta@demo.test');
  await expect(week(page)).toBeVisible();
  // Se apunta qué suena de verdad (con sonido), sin depender de los altavoces.
  await page.addInitScript(() => {
    const played: string[] = [];
    Object.assign(window, { played });
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!this.muted) played.push(this.src.split('/').pop()!.split('.')[0]);
      return play.call(this);
    };
  });
  await page.clock.install();
  await page.goto('/timer');
  await page.getByRole('radio', { name: 'Tabata' }).click();
  await field(page, 'Rondas').fill('2');
  await button(page, 'Empezar').click();
  await expect(page.getByText('Prepárate')).toBeVisible();
  await page.clock.runFor(11_000);
  await expect(page.getByText('Trabajo 1 de 2')).toBeVisible();
  await button(page, 'Pausar').click();
  await page.clock.runFor(60_000);
  await expect(page.getByText('Trabajo 1 de 2')).toBeVisible();
  await button(page, 'Seguir').click();
  await page.clock.runFor(20_000);
  await expect(page.getByText('Descanso 1 de 2')).toBeVisible();
  await page.clock.runFor(30_000);
  await expect(page.getByText('¡Tiempo!')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { played: string[] }).played)).toEqual([
    'tick', 'tick', 'tick', 'go', 'tick', 'tick', 'tick', 'rest', 'tick', 'tick', 'tick', 'go', 'tick', 'tick', 'tick', 'end',
  ]);
});

test('quien lleva la plataforma ve el estado y el uso, sin datos de los socios', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'plataforma@demo.test');
  await button(page, 'Panel de la app').click();
  // En local nadie hace copias, y el panel lo dice.
  await expect(page.getByText('El servidor aún no tiene ninguna copia de seguridad.')).toBeVisible();
  await expect(page.getByText('Todavía ninguna')).toBeVisible();
  // Ni manda correos de aviso: no hay a qué función llamar.
  await expect(page.getByText('Sin activar en este servidor')).toBeVisible();
  await expect(page.getByText(/centros? cobran? (todavía )?en la app/)).toBeVisible();
  await expect(page.getByText('Box Demo', { exact: true })).toBeVisible();
  await expect(page.getByText(/@demo\.test/)).toHaveCount(0);
  await page.getByRole('link', { name: 'Roadmap' }).click();
  await expect(page.getByRole('heading', { name: 'Roadmap' })).toBeVisible();
  await page.getByRole('link', { name: 'Documentación' }).click();
  await expect(page.getByRole('heading', { name: 'Documentación' })).toBeVisible();
  await page.getByRole('link', { name: 'Centros' }).click();
  await expect(button(page, /^Nuevo centro/)).toBeVisible();
});

test('quien no lleva la plataforma no entra en el panel', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  await page.goto('/panel');
  await expect(week(page)).toBeVisible();
  await expect(page.getByText('Estado de la app')).toHaveCount(0);
});

test('las reservas se abren una vez a la semana', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin@demo.test');
  await expect(week(page)).toBeVisible();
  const option = (name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true });
  await page.goto('/manage/settings');
  await option('Una vez a la semana').click();
  await field(page, 'Hora a la que se abren').fill('23:59');
  await expect(page.getByText('Cada domingo a las 23:59 se abre entera la semana siguiente', { exact: false })).toBeVisible();
  await button(page, 'Guardar ajustes').click();
  await expect(page.getByText('Ajustes guardados')).toBeVisible();
  await page.goto('/');
  await button(page, 'Semana siguiente').click();
  await expect(page.getByText(/^Las reservas para estas clases se abren .* a las 23:59\.$/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Reservar: / })).toHaveCount(0);

  await page.goto('/manage/settings');
  await option('Cada día').click();
  await button(page, 'Guardar ajustes').click();
  await expect(page.getByText('Ajustes guardados')).toBeVisible();
});

test('el contrato de datos: la plataforma lo activa, el centro lo acepta y se apaga', async ({ page, browser }) => {
  await page.goto('/');
  await signIn(page, 'plataforma@demo.test');
  await expect(button(page, 'Gestionar los centros')).toBeVisible();
  await page.goto('/panel/contract');
  const open = async () => { if (!await field(page, 'Texto del contrato').isVisible()) await button(page, /^Borrador/).click(); };
  await expect(button(page, /^Borrador/)).toBeVisible();
  await open();
  // Con huecos no se puede activar.
  const version = `Versión ${unique()}`;
  await field(page, 'Texto del contrato').fill(`# ${version}\nCon NIF [[el NIF]].`);
  await button(page, 'Guardar borrador').click();
  await expect(page.getByText('Al borrador le falta por rellenar', { exact: false })).toBeVisible();
  await expect(button(page, 'Activar')).toBeDisabled();
  await open();
  await field(page, 'Texto del contrato').fill(`# ${version}\nBarzen cuida **los datos**.\n- De los socios`);
  await button(page, 'Guardar borrador').click();
  await expect(page.getByText('Al borrador le falta por rellenar', { exact: false })).toHaveCount(0);
  await button(page, 'Activar').click();
  await button(page, 'Activar').click(); // la confirmación
  await expect(page.getByText('Se está pidiendo', { exact: true })).toBeVisible();

  try {
    const context = await browser.newContext();
    const admin = await context.newPage();
    await admin.goto('/');
    await signIn(admin, 'admin@demo.test');
    await expect(week(admin)).toBeVisible();
    await admin.goto('/manage');
    // La primera vez hace falta; si ya aceptó otro, es uno nuevo.
    await admin.getByRole('link', { name: /Hay un contrato de datos nuevo|Acepta el contrato de datos/ }).first().click();
    await expect(admin.getByRole('heading', { name: version })).toBeVisible();
    await expect(button(admin, 'Aceptar el contrato')).toBeDisabled();
    await field(admin, 'Nombre o razón social del centro').fill('Centro Inventado SL');
    await field(admin, 'NIF del centro').fill('B-12345674');
    await field(admin, 'Domicilio del centro').fill('Calle Inventada 1, Granada');
    await field(admin, 'Quién lo acepta').fill('Marta Admin');
    await field(admin, 'Su DNI o NIE').fill('12345678Z');
    await field(admin, 'Su cargo').fill('Titular');
    await admin.getByRole('checkbox', { name: 'Puedo firmar en nombre del centro.' }).click();
    await admin.getByRole('checkbox', { name: 'He leído el contrato de datos y lo acepto.' }).click();
    await button(admin, 'Aceptar el contrato').click();
    await expect(admin.getByText('Marta Admin, Titular').first()).toBeVisible();
    const download = admin.waitForEvent('download');
    await admin.getByRole('button', { name: 'Guardar una copia' }).first().click();
    expect((await download).suggestedFilename()).toMatch(/^contrato-datos-barzen-.*\.txt$/);
    await admin.goto('/manage/members');
    await expect(button(admin, /^Invitar a una persona/)).toBeVisible();
    await context.close();

    await page.reload();
    await button(page, /^Box Demo/).click();
    await expect(page.getByText('Marta Admin, Titular').first()).toBeVisible();
  } finally {
    await button(page, 'Dejar de pedirlo').click();
    await button(page, 'Dejar de pedirlo').click(); // la confirmación
    await expect(page.getByText('Apagado', { exact: true })).toBeVisible();
  }
});
