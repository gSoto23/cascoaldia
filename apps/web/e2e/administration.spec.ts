import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readMail } from '../../api/test/mailbox.js';
import { enrol, enterPassword, expectNoOverflow, newAdministrator } from './manager.js';

const name = `Planta ${randomUUID().slice(0, 8)}`;
let administrator: Awaited<ReturnType<typeof newAdministrator>>;

test.beforeAll(async () => {
  administrator = await newAdministrator(name);
});

test.afterAll(() => administrator.remove());

test('el administrador activa una empresa, invita al encargado y la apaga', async ({
  page,
  browser,
}) => {
  const email = `${randomUUID()}@planta-ejemplo.test`;
  await page.goto('/');
  await enterPassword(page, administrator.email, administrator.password);
  await enrol(page, administrator.password);
  await expect(page.getByRole('heading', { name: 'Empresas' })).toBeVisible();
  await expectNoOverflow(page);

  await page.getByRole('link', { name: 'Agregar' }).click();
  await page.getByLabel('Nombre de la empresa').fill(name);
  await page.getByLabel(/^Plan/).fill('Piloto');
  await page.getByRole('button', { name: 'Activar la empresa' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await page.getByLabel('Nombre completo del encargado').fill('Marco Solano');
  await page.getByLabel('Correo').fill(email);
  await page.getByRole('button', { name: 'Invitar' }).click();
  await expect(page.getByText(`Le mandamos la invitación a ${email}.`)).toBeVisible();
  await expect(page.getByText('Todavía no eligió su contraseña')).toBeVisible();
  await expectNoOverflow(page);

  const [mail = ''] = await readMail(`http://127.0.0.1:${process.env.MAIL_PORT ?? ''}`, email);
  const outside = await browser.newContext(test.info().project.use);
  const manager = await outside.newPage();
  await manager.goto(/http\S+\/clave#\S+/.exec(mail)?.[0] ?? '');
  await manager.getByLabel('Contraseña nueva').fill(administrator.password);
  await manager.getByRole('button', { name: 'Guardar la contraseña' }).click();
  await manager.getByRole('link', { name: 'Ir a la entrada' }).click();
  await enterPassword(manager, email, administrator.password);
  await expect(manager.getByRole('link', { name: 'Hoy' })).toBeVisible();

  await page.getByRole('button', { name: 'Apagarla' }).click();
  await page.getByRole('button', { name: 'Apagar la empresa' }).click();
  await expect(page.getByText('Sus encargados no pueden entrar.')).toBeVisible();
  await manager.reload();
  await expect(manager.getByRole('link', { name: 'Hoy' })).toBeHidden();
  await expect(manager.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  await outside.close();
});
