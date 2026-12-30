import { badgeOwnerSchema, rosterSchema } from '@radarepp/schema';
import { expect, type Page, test } from '@playwright/test';
import { rmSync } from 'node:fs';
import {
  enterPassword,
  expectNoOverflow,
  newCompany,
  seeing,
  sign,
  video,
  watch,
} from './manager.js';

const LATER = '2099-01-01';
const soon = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function signIn(page: Page) {
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
}

/** Like a USB reader: it types the code and presses Enter. */
async function read(page: Page, badge: string) {
  await page.keyboard.type(badge);
  await page.keyboard.press('Enter');
}

test('encontrar a quién entregarle, y volver a donde se estaba', async ({ page }) => {
  const problems = watch(page);
  const ana = await company.person('Ana Inventada', { induction: LATER, helmet: LATER });
  await company.person('Berta Inventada', { induction: LATER, helmet: soon });
  await company.person('Carla Inventada', { induction: LATER });
  // These people were created without a signature file.
  await page.route('**/api/deliveries/*/signature', (route) => route.fulfill({ status: 204 }));
  await signIn(page);
  await page.goto(company.at('/entregar'));

  const people = page.getByRole('main').getByRole('listitem');
  await expect(people).toHaveText([/Carla.*Casco$/, /Berta.*Casco: vence en \d+ días/, /Ana/]);
  await page.getByLabel('Buscar').fill('BERTA');
  await expect(people).toHaveCount(1);
  await page.getByLabel('Buscar').fill('zzz');
  await expect(page.getByText('No hay nadie con ese dato.')).toBeVisible();
  // Someone who types in the search is not a reader.
  await page.getByLabel('Buscar').fill('');
  await page.getByLabel('Buscar').focus();
  await read(page, 'ana inventada');
  await expect(people).toHaveCount(1);
  await page.getByLabel('Buscar').fill('');
  await expectNoOverflow(page);

  // What is about to expire comes marked, and nothing asks for a size it does not have.
  await people.filter({ hasText: 'Berta' }).getByRole('link').click();
  await expect(page.getByRole('checkbox')).toBeChecked();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(heading(page, 'Casco')).toBeVisible();
  await expect(page.getByText('Talla M')).toBeHidden();
  await sign(page);
  await page.getByRole('button', { name: 'Guardar entrega' }).click();
  await expect(heading(page, 'Entregado')).toBeVisible();

  // From the record, back to the record.
  await page.getByRole('link', { name: 'Ver el expediente' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Entregar equipo' }).click();
  await expect(heading(page, '¿Qué se le entrega?')).toBeVisible();
  await page.getByRole('link', { name: 'Volver' }).click();
  await expect(heading(page, 'Berta Inventada')).toBeVisible();

  await page.goto(company.at('/entregar'));
  await expect(people).toHaveCount(3);
  await read(page, 'a'.repeat(22));
  await expect(page.getByText('Ese carné no es de nadie de la lista.')).toBeVisible();
  await expectNoOverflow(page);
  await read(page, ana.badge);
  await expect(heading(page, '¿Qué se le entrega?')).toBeVisible();
  await expect(page.getByRole('main').getByText('Ana Inventada')).toBeVisible();

  // Contractors bring their own.
  await page.route('**/api/people?*', async (route) => {
    const response = await route.fetch();
    const roster = rosterSchema.parse(await response.json());
    await route.fulfill({ response, json: { ...roster, people: [], found: 0 } });
  });
  await page.route('**/api/people/badge', async (route) => {
    const response = await route.fetch();
    const { owner } = badgeOwnerSchema.parse(await response.json());
    await route.fulfill({ response, json: { owner: { ...owner, kind: 'contractor' } } });
  });
  await page.goto(company.at('/entregar'));
  await expect(page.getByText('Nadie tiene equipo pendiente.')).toBeVisible();
  await read(page, ana.badge);
  await expect(page.getByText('Ana Inventada es contratista')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Revisar su equipo' })).toBeVisible();
  await expectNoOverflow(page);
  expect(problems).toEqual([]);
});

test('la cámara encuentra a la persona para entregarle', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Solo Chromium acepta un video en lugar de la cámara');
  const ana = await company.person('Ana Inventada', { induction: LATER });
  await company.person('Berta Inventada', { induction: LATER });
  const path = test.info().outputPath('carne.y4m');
  video(path, ana.badge);
  const camera = await seeing(path);
  try {
    const page = await camera.newPage();
    const problems = watch(page);
    await signIn(page);
    await page.goto(company.at('/entregar'));
    await page.getByRole('button', { name: 'Escanear el carné' }).click();
    await expect(heading(page, '¿Qué se le entrega?')).toBeVisible();
    await expect(page.getByRole('main').getByText('Ana Inventada')).toBeVisible();
    await expect(page.getByRole('checkbox')).toBeChecked();
    expect(problems).toEqual([]);
  } finally {
    await camera.close();
    rmSync(path);
  }
});
