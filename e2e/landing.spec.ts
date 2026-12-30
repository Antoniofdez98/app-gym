/** La página para boxes. Hace falta haber compilado con los datos `LANDING_…`. */
import { existsSync } from 'node:fs';

import { expect, test } from '@playwright/test';

test.skip(!existsSync('dist/boxes.html'), 'compilada sin los datos del responsable');

test('las páginas llevan la política de seguridad, la imagen para compartir y su título', async ({ page, request }) => {
  for (const [path, image] of [['/', '/share.png'], ['/boxes', '/boxes-files/share.png']]) {
    const html = await (await request.get(path)).text();
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toMatch(new RegExp(`og:image" content="[^"]*${image}"`));
    expect((await request.get(image)).headers()['content-type']).toBe('image/png');
  }
  await page.goto('/sign-in');
  await expect(page).toHaveTitle('Entra y reserva tu clase · Barzen');
  await page.getByRole('button', { name: 'Crear una cuenta' }).click();
  await expect(page).toHaveTitle('Crea tu cuenta · Barzen');
});

test('las páginas que piden las tiendas se abren y dicen a quién escribir', async ({ page, request }) => {
  for (const [path, title] of [['/privacidad', 'Privacidad de la app'], ['/normas', 'Normas de uso'], ['/ayuda', 'Ayuda'], ['/borrar-cuenta', 'Borrar tu cuenta de Barzen'], ['/instalar', 'Instalar Barzen']]) {
    expect(await (await request.get(path)).text()).toContain('http-equiv="Content-Security-Policy"');
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('main').getByRole('link', { name: /@/ }).first()).toHaveAttribute('href', /^mailto:.+@/);
    expect(await page.locator('body').innerText()).not.toContain('{{');
  }
  await page.goto('/sign-up');
  // En otra pestaña, para no perder lo que ya se ha escrito.
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Cómo se usan tus datos' }).click();
  await expect(await opened).toHaveURL(/\/privacidad$/);
});

test('genera otra sesión y la solicitud llega a la plataforma', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });

  await page.goto('/boxes');
  await expect(page.locator('#board h2')).toHaveText('Barre: cuerpo entero');
  await expect(page.getByRole('radio', { name: 'CrossFit' })).toBeHidden();
  await page.getByRole('radio', { name: 'Yoga', exact: true }).check();
  await expect(page.locator('#board h2')).toHaveText('Yoga: cuerpo entero');
  await expect(page.locator('#board')).toContainText('Savasana');
  await page.getByRole('radio', { name: 'Gimnasio', exact: true }).check();
  await expect(page.locator('#board h2')).toHaveText('Funcional: cuerpo entero');
  await page.getByRole('radio', { name: 'Parte inferior' }).check();
  await page.getByRole('radio', { name: 'Hyrox' }).check();
  await expect(page.locator('#board h2')).toHaveText('Hyrox: parte inferior');

  const gym = `Box ${Date.now()}`;
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByRole('status')).toContainText('Escribe tu nombre.');
  await page.getByLabel('Tu nombre').fill('Eva');
  await page.getByLabel('Nombre del centro').fill(gym);
  await page.getByLabel(/^Tipo de centro/).selectOption('Gimnasio');
  await page.getByLabel('Correo', { exact: true }).fill('eva@box.test');
  await page.getByLabel(/^Socios/).selectOption('De 41 a 80');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByRole('status')).toHaveText('Recibido. Te responderemos por correo.');
  expect(problems).toEqual([]);

  await page.goto('/');
  await page.getByLabel('Correo', { exact: true }).filter({ visible: true }).fill('plataforma@demo.test');
  await page.getByLabel('Contraseña', { exact: true }).filter({ visible: true }).fill('demo1234');
  await page.getByRole('button', { name: 'Entrar', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText(/solicitud(es)? sin responder/)).toBeVisible();
  await page.getByRole('button', { name: 'Gestionar los centros' }).click();
  await expect(page.getByText(gym)).toBeVisible();
  await expect(page.getByText(/Gimnasio, De 41 a 80 socios/).first()).toBeVisible();
  await page.getByRole('button', { name: `Marcar como respondida: ${gym}` }).click();
  await expect(page.getByRole('button', { name: `Marcar como sin responder: ${gym}` })).toBeVisible();
});
