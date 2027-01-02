import { expect, type Page, test } from '@playwright/test';
import { type Devices, devicesSchema } from '@radarepp/schema';
import { randomUUID } from 'node:crypto';
import {
  enrol,
  enterPassword,
  expectNoOverflow,
  newAdministrator,
  newCompany,
  watch,
} from './manager.js';

const name = `Planta ${randomUUID().slice(0, 8)}`;
let administrator: Awaited<ReturnType<typeof newAdministrator>>;
let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  administrator = await newAdministrator(name);
  company = await newCompany(name);
});

test.afterAll(async () => {
  await company.remove();
  await administrator.remove();
});

const line = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text });

test('el administrador de RadarEPP ve cómo está cada estación y desconecta una', async ({
  page,
}) => {
  await company.device('Portería norte', { silent: 40 });
  await company.device('Portería sur', { camera: false });
  await company.device('Bodega', { waiting: 3 });
  await company.device('Celular de Karla', { kind: 'phone', silent: 600 });
  // Other journeys and the example plant connect theirs too.
  await page.route('**/api/administration/devices', async (route) => {
    const answer = await route.fetch();
    const { devices } = devicesSchema.parse(await answer.json());
    const own: Devices = { devices: devices.filter(({ companyId }) => companyId === company.id) };
    await route.fulfill({ json: own });
  });

  await page.goto('/');
  await enterPassword(page, administrator.email, administrator.password);
  await enrol(page, administrator.password);
  const problems = watch(page);
  await page.getByRole('link', { name: 'Estaciones', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Estaciones y celulares' })).toBeVisible();

  const north = line(page, 'Portería norte');
  await expect(north.getByRole('img', { name: 'No responde' })).toBeVisible();
  await expect(north.getByText('No responde, y a esta hora se usa.')).toBeVisible();
  await expect(north.getByText('versión anterior')).toBeVisible();
  await expect(line(page, 'Portería sur').getByText('La cámara no abre.')).toBeVisible();
  await expect(line(page, 'Bodega').getByText('Tiene 3 ingresos sin enviar.')).toBeVisible();
  const phone = line(page, 'Celular de Karla');
  await expect(phone.getByRole('img', { name: 'Sin señal' })).toBeVisible();
  // What needs someone goes first.
  await expect(page.locator('.list b')).toHaveText([
    'Portería norte',
    'Portería sur',
    'Bodega',
    'Celular de Karla',
  ]);
  await expectNoOverflow(page);

  await page.getByRole('button', { name: 'Con problemas 2' }).click();
  await expect(page.locator('.list b')).toHaveCount(2);
  await page.getByRole('button', { name: 'Celulares 1' }).click();
  await expect(page.locator('.list b')).toHaveText(['Celular de Karla']);
  await page.getByRole('button', { name: 'Todos 4' }).click();
  await page.getByRole('searchbox', { name: 'Buscar' }).fill('sur');
  await expect(page.locator('.list b')).toHaveText(['Portería sur']);

  await page.getByRole('button', { name: /^Desconectar Portería sur/ }).click();
  await expect(page.getByText(/se pierde lo que no haya enviado/)).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Desconectar', exact: true }).click();
  await expect(page.getByText(`Portería sur, de ${name}, quedó sin conexión.`)).toBeVisible();
  await expect(page.getByText('No hay ninguno así.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('el administrador de una planta no tiene esa pantalla', async ({ page }) => {
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Estaciones', exact: true })).toHaveCount(0);
  const status = await page.evaluate(
    async (address) => (await fetch(address)).status,
    company.at('/api/administration/devices'),
  );
  expect(status).toBe(403);
});
