import { expect, type Page, test } from '@playwright/test';
import sharp from 'sharp';
import { enterPassword, newCompany } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

/** What this page brought, and if it traveled or the browser had it. */
const brought = (page: Page) =>
  page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((entry) => entry as PerformanceResourceTiming)
      .map(({ name, transferSize }) => ({ name, traveled: transferSize > 0 })),
  );

test('a photo and the files of the application are not brought two times', async ({ page }) => {
  const { id } = await company.person('Ana Inventada', {});
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  const photo = page.locator('img.photo');
  const loaded = () =>
    expect
      .poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  const change = async (background: string) => {
    const data = await sharp({ create: { width: 800, height: 1000, channels: 3, background } })
      .jpeg()
      .toBuffer();
    const sent = await page.request.put(company.at(`/api/people/${id}/photo`), {
      data,
      headers: { 'Content-Type': 'image/jpeg', Origin: new URL(page.url()).origin },
    });
    expect(sent.status()).toBe(204);
  };
  const photos = async () => (await brought(page)).filter(({ name }) => name.includes('/photo/'));

  await expect(page.getByRole('heading', { name: 'personas están al día' })).toBeVisible();
  await change('#456');
  await page.goto(company.at('/personal'));
  await loaded();
  expect(await photos()).toEqual([expect.objectContaining({ traveled: true })]);

  await page.goto(company.at('/personal?q=Ana'));
  await loaded();
  expect(await photos()).toEqual([expect.objectContaining({ traveled: false })]);
  const files = (await brought(page)).filter(({ name }) => name.includes('/assets/'));
  expect(files.length).toBeGreaterThan(0);
  expect(files.filter(({ traveled }) => traveled)).toEqual([]);

  // A new photo has another address.
  await change('#654');
  await page.goto(company.at('/personal'));
  await loaded();
  const [last] = await photos();
  expect(last?.traveled).toBe(true);

  // What stays in the browser is not for who uses it later.
  const see = () => page.evaluate(async (name) => (await fetch(name)).status, last?.name ?? '');
  expect(await see()).toBe(200);
  await page.context().clearCookies();
  expect(await see()).toBe(401);
});

test('each one brings only its own part', async ({ page }) => {
  await page.goto(company.at('/perfil'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const names = (await brought(page)).map(({ name }) => name).join('\n');
  expect(names).toContain('/Profile-');
  expect(names).not.toMatch(/\/(Manager|Administrator|Gate|App)-/);
});

test('a part that does not arrive says so, and can be asked for again', async ({ page }) => {
  await page.route('**/assets/Profile-*.js', (route) => route.abort());
  await page.goto(company.at('/perfil'));
  await expect(page.getByRole('heading', { name: 'No se pudo abrir' })).toBeVisible();
  await page.unroute('**/assets/Profile-*.js');
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(page.getByRole('heading', { name: 'No se pudo abrir' })).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('a file that is gone does not become the page', async ({ request }) => {
  const gone = await request.get('/assets/gone-00000000.js');
  expect(gone.status()).toBe(404);
  expect(gone.headers()['cache-control']).toBeUndefined();
  expect((await request.get('/')).headers()['cache-control']).toBe('no-cache');
  const api = await request.get('/api/health');
  expect(api.headers()['cache-control']).toBe('no-store');
});
