import { chromium, expect, type Page, test } from '@playwright/test';
import { gateListSchema, pairingSchema } from '@radarepp/schema';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function read(station: Page, badge: string) {
  await station.keyboard.type(badge);
  await station.keyboard.press('Enter');
}

test('the station looks for the equipment, and the plant decides what happens without it', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'It is a tall screen of its own');
  test.setTimeout(240_000);
  const ana = await company.person('Ana Solís Mora', {
    induction: '2099-01-01',
    helmet: '2099-01-01',
  });
  const luis = await company.person('Luis Pérez Rojas', { helmet: '2099-01-01' });
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();

  const { token } = await page
    .evaluate(async (address) => {
      const response = await fetch(address, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Estación norte' }),
      });
      return (await response.json()) as { token: string };
    }, company.at('/api/gate-phones'))
    .then((answer) => pairingSchema.parse(answer));

  // Its camera shows a drawing without any badge.
  const browser = await chromium.launch({
    channel: 'chromium',
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  try {
    const station = await (
      await browser.newContext({ viewport: { width: 1080, height: 1920 } })
    ).newPage();
    const problems = watch(station);
    // The program of the station is not here: this answers for it.
    let sees: string[] = [];
    /** Only in one of every two pictures. */
    let blinks = false;
    let works = true;
    let looks = 0;
    let sent = 0;
    await station.route('**/station/look*', async (route) => {
      looks++;
      sent = route.request().postDataBuffer()?.length ?? 0;
      await (works
        ? route.fulfill({ json: { equipment: blinks && looks % 2 ? [] : sees } })
        : route.abort());
    });
    await station.goto(company.at(`/estacion#${token}`));
    await station.getByRole('button', { name: 'Conectar' }).click();
    await station.getByLabel('PIN de 4 números').fill('2580');
    await station.getByLabel('Repetilo').fill('2580');
    await station.getByRole('button', { name: 'Guardar el PIN' }).click();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
    await expect(station.getByText('Estación norte')).toBeVisible();

    // With the helmet on, nobody touches anything.
    sees = ['helmet'];
    await read(station, ana.badge);
    await expect(heading(station, 'Hola, Ana')).toBeVisible();
    await expect(heading(station, 'Pasa')).toBeVisible();
    expect(sent).toBeGreaterThan(1000);
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();

    // The induction decides before the camera.
    await read(station, luis.badge);
    await expect(heading(station, 'No pasa')).toBeVisible();
    await expect(station.getByText('Le falta la inducción.')).toBeVisible();
    await expect(station.getByRole('button', { name: 'Soy el guarda' })).toBeHidden();
    await station.reload();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();

    // One picture alone does not count: it asks to show it, and lets the person in with an alert.
    blinks = true;
    await read(station, ana.badge);
    await expect(heading(station, 'Mostrá tu casco')).toBeVisible({ timeout: 15_000 });
    await expectNoOverflow(station);
    await expect(heading(station, 'Pasa, con aviso')).toBeVisible({ timeout: 15_000 });
    await expect(station.getByText('La cámara no vio: casco.')).toBeVisible();

    // The manager makes it stop people.
    await page.goto(company.at('/ajustes/estacion'));
    await expect(page.getByLabel('Confirmar la cara')).not.toBeChecked();
    // Without a key of Amazon, there is nothing to turn on.
    await expect(page.getByLabel('Confirmar la cara')).toBeDisabled();
    await page.getByRole('group', { name: 'Casco' }).getByLabel('No pasa').check();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Guardado.')).toBeVisible();
    await expectNoOverflow(page);
    await station.reload();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
    const list = station.waitForResponse('**/gate-access/list');
    await station.evaluate(() => dispatchEvent(new Event('online')));
    await list;
    // The station keeps it before using it.
    await station.waitForTimeout(1000);

    // Not even when the program does not answer, until the guard says so.
    works = false;
    await read(station, ana.badge);
    await expect(heading(station, 'No pasa')).toBeVisible({ timeout: 30_000 });
    await expect(station.getByText('La cámara no pudo revisar.')).toBeVisible();
    await station.getByRole('button', { name: 'Soy el guarda' }).click();
    await station.getByLabel('Nombre del guarda').fill('Rosa Araya');
    await station.getByLabel('PIN').fill('1111');
    await station.getByRole('button', { name: 'Dejar pasar' }).click();
    await expect(station.getByText('Ese no es el PIN.')).toBeVisible();
    await station.getByLabel('PIN').fill('2580');
    await station.getByRole('button', { name: 'Dejar pasar' }).click();
    await expect(heading(station, 'Pasa')).toBeVisible();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();

    // Amazon is not here: this says that Ana accepted, and answers for the server.
    works = true;
    blinks = false;
    let same: boolean | undefined = true;
    const faces: number[] = [];
    await station.route('**/api/gate-access/people/*/face', async (route) => {
      expect(route.request().url()).toContain(ana.id);
      faces.push(route.request().postDataBuffer()?.length ?? 0);
      await (same === undefined ? route.abort() : route.fulfill({ json: { same } }));
    });
    await station.route('**/api/gate-access/list', async (route) => {
      const answer = await route.fetch();
      const all = gateListSchema.parse(await answer.json());
      const people = all.people.map((one) => ({ ...one, face: one.id === ana.id }));
      await route.fulfill({ json: { ...all, people } });
    });
    await station.reload();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
    const withFaces = station.waitForResponse('**/gate-access/list');
    await station.evaluate(() => dispatchEvent(new Event('online')));
    await withFaces;
    await station.waitForTimeout(1000);
    await read(station, ana.badge);
    await expect(station.getByText('Tu cara')).toBeVisible();
    await expect(heading(station, 'Pasa')).toBeVisible();
    // One is enough, because each one costs.
    expect(faces).toHaveLength(1);
    expect(faces[0]).toBeGreaterThan(1000);
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();

    // Another face, or no internet: the guard decides, and the reason is not the same.
    for (const [answer, reason] of [
      [false, 'La cámara no confirmó que fuera la persona del carné.'],
      [undefined, 'No se pudo confirmar la cara: falta internet o Amazon no respondió.'],
    ] as const) {
      same = answer;
      faces.length = 0;
      await station.reload();
      // Before that, nobody listens to the reader, and half a code is another code.
      await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
      await read(station, ana.badge);
      await expect(heading(station, 'No pasa')).toBeVisible({ timeout: 35_000 });
      await expect(station.getByText(reason)).toBeVisible();
      await expect(station.getByText('La cámara no vio')).toBeHidden();
      await expect(station.getByRole('button', { name: 'Soy el guarda' })).toBeVisible();
      expect(faces.length).toBeGreaterThan(1);
      expect(faces.length).toBeLessThanOrEqual(5);
    }
    expect(problems.filter((problem) => !problem.includes('ERR_FAILED'))).toEqual([]);

    await expect(async () => {
      await page.goto(company.at('/ingresos'));
      await expect(page.getByText('Lo dejó pasar Rosa Araya.')).toBeVisible({ timeout: 2000 });
    }).toPass();
    await expect(page.getByLabel('Pasó con aviso')).toHaveCount(2);
  } finally {
    await browser.close();
  }
});
