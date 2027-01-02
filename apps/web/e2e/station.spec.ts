import { chromium, expect, type Page, type Route, test } from '@playwright/test';
import { type GateList, gateListSchema, pairingSchema } from '@radarepp/schema';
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

/** A connected station, with someone else at the settings. The program of the station is not here. */
async function open(page: Page, onLook: (route: Route) => Promise<void>) {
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
  const station = await (
    await browser.newContext({ viewport: { width: 1080, height: 1920 } })
  ).newPage();
  const problems = watch(station);
  await station.route('**/station/look*', onLook);
  await station.route('**/station/state', (route) =>
    route.fulfill({ json: { model: 'modelo-inventado' } }),
  );
  await station.goto(company.at(`/estacion#${token}`));
  await station.getByRole('button', { name: 'Conectar' }).click();
  await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
  await expect(station.getByText('Estación norte')).toBeVisible();
  // It says how it is without anyone asking.
  await expect
    .poll(() => company.lastDevice())
    .toMatchObject({
      name: 'Estación norte',
      kind: 'station',
      model: 'modelo-inventado',
      waiting: 0,
    });
  return { browser, station, problems };
}

/** The next list comes changed, and the station has it before using it. */
async function changeList(station: Page, change: (list: GateList) => GateList) {
  await station.route('**/api/gate-access/list', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ json: change(gateListSchema.parse(await answer.json())) });
  });
  await bringList(station);
}

async function bringList(station: Page) {
  await station.reload();
  await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
  const list = station.waitForResponse('**/gate-access/list');
  await station.evaluate(() => dispatchEvent(new Event('online')));
  await list;
  // The station keeps it before using it.
  await station.waitForTimeout(1000);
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
  let sees: string[] = [];
  /** Only in one of every two pictures. */
  let blinks = false;
  let works = true;
  let looks = 0;
  let sent = 0;
  const { browser, station, problems } = await open(page, async (route) => {
    looks++;
    sent = route.request().postDataBuffer()?.length ?? 0;
    await (works
      ? route.fulfill({ json: { equipment: blinks && looks % 2 ? [] : sees } })
      : route.abort());
  });
  try {
    // While it waits, it shows how it works, with only the steps of this station.
    const steps = station.getByRole('region', { name: 'Cómo funciona' }).getByRole('listitem');
    await expect(steps).toHaveCount(3);
    await expect(steps.filter({ hasText: 'Retrocedé' })).toHaveAttribute('aria-current', 'step');
    await expectNoOverflow(station);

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
    await expect(station.getByText('Buscá a tu supervisor.')).toBeVisible();
    await station.reload();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();

    // One picture alone does not count: it asks to show it, and lets the person in with an alert.
    blinks = true;
    await read(station, ana.badge);
    await expect(heading(station, 'Mostrá tu casco')).toBeVisible({ timeout: 15_000 });
    await expect(station.getByText('Ponete el casco y mirá al frente')).toBeVisible();
    await expectNoOverflow(station);
    await expect(heading(station, 'Pasa, con aviso')).toBeVisible({ timeout: 15_000 });
    await expect(station.getByText('La cámara no vio: casco.')).toBeVisible();

    // The manager makes it stop people.
    await page.goto(company.at('/ajustes/estacion'));
    await expect(page.getByLabel('Confirmar la cara')).not.toBeChecked();
    // Without a key of Amazon, there is nothing to turn on.
    await expect(page.getByLabel('Confirmar la cara')).toBeDisabled();
    // Nobody has to wear a vest here.
    await expect(page.getByText('Ningún puesto lo pide: no se revisa')).toBeVisible();
    await page.getByRole('button', { name: 'Quitar chaleco' }).click();
    await expect(page.getByText('Ya no revisa: chaleco.')).toBeVisible();
    await expect(page.getByLabel('Si falta: chaleco')).toBeHidden();
    await page.getByLabel('Si falta: casco').selectOption('Si falta, no pasa');
    await expect(page.getByText('Guardado.')).toBeVisible();
    await expectNoOverflow(page);
    await bringList(station);

    // Not even when the program does not answer, and there is nobody to let the person in.
    works = false;
    await read(station, ana.badge);
    await expect(heading(station, 'No pasa')).toBeVisible({ timeout: 30_000 });
    await expect(station.getByText('La cámara no pudo revisar.')).toBeVisible();
    await expect(station.getByText('Buscá a tu supervisor.')).toBeVisible();
    await expect(station.getByText('Le avisamos al encargado.')).toBeVisible();
    await expect(station.getByRole('main').getByRole('button')).toHaveCount(0);
    await expectNoOverflow(station);

    // One person of the team checks it, and it is ready for everybody.
    await station.reload();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
    await station.evaluate(() => dispatchEvent(new Event('online')));
    await expect(async () => {
      await page.goto(company.at('/hoy'));
      const task = page.getByRole('link', { name: 'Detenidos en la estación 1' });
      await expect(task).toBeVisible({ timeout: 3000 });
      await task.click();
    }).toPass();
    await expect(page.getByText('1 por revisar')).toBeVisible();
    await expect(page.getByText('La cámara no pudo revisar.')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Listo: sí cumplía' }).click();
    await expect(page.getByText('Nadie espera una revisión.')).toBeVisible();
    await expect(page.getByText('Lo revisó Karla Méndez')).toBeVisible();
    await expectNoOverflow(page);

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
    await changeList(station, (list) => ({
      ...list,
      people: list.people.map((one) => ({ ...one, face: one.id === ana.id })),
    }));
    await read(station, ana.badge);
    await expect(station.getByText('Tu cara')).toBeVisible();
    await expect(heading(station, 'Pasa')).toBeVisible();
    // One is enough, because each one costs.
    expect(faces).toHaveLength(1);
    expect(faces[0]).toBeGreaterThan(1000);
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();

    // Another face, or no internet: someone has to check, and the reason is not the same.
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
      await expect(station.getByText('Buscá a tu supervisor.')).toBeVisible();
      expect(faces.length).toBeGreaterThan(1);
      expect(faces.length).toBeLessThanOrEqual(5);
    }

    expect(problems.filter((problem) => !problem.includes('ERR_FAILED'))).toEqual([]);

    await expect(async () => {
      await page.goto(company.at('/ingresos'));
      await expect(page.getByLabel('Pasó con aviso')).toHaveCount(1, { timeout: 2000 });
    }).toPass();
  } finally {
    await browser.close();
  }
});

test('the person answers for what the camera does not recognize', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'It is a tall screen of its own');
  test.setTimeout(180_000);
  const ana = await company.person('Ana Solís Mora', {
    induction: '2099-01-01',
    helmet: '2099-01-01',
  });
  const { browser, station, problems } = await open(page, (route) =>
    route.fulfill({ json: { equipment: ['helmet'] } }),
  );
  try {
    const more = [
      { name: 'Guantes', picture: 'gloves' as const, expiresOn: '2099-01-01' },
      { name: 'Arnés', picture: 'other' as const, expiresOn: '2099-01-01' },
    ];
    await changeList(station, (list) => ({
      ...list,
      checks: { ...list.checks, gloves: 'warn', other: 'block' },
      people: list.people.map((one) => ({ ...one, equipment: [...one.equipment, ...more] })),
    }));
    await expect(station.getByText('Contestá en la pantalla')).toBeVisible();
    const ask = async () => {
      await read(station, ana.badge);
      await expect(heading(station, 'Ana, ¿traés esto?')).toBeVisible();
    };
    await ask();
    await expectNoOverflow(station);
    await station.getByRole('button', { name: 'Sí, traigo todo' }).click();
    await expect(heading(station, 'Hola, Ana')).toBeVisible();
    await expect(heading(station, 'Pasa')).toBeVisible();
    await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
    // Each one has its own choice.
    for (const [lacks, answer] of [
      ['Guantes', 'Pasa, con aviso'],
      ['Arnés', 'No pasa'],
    ] as const) {
      await ask();
      await station.getByRole('button', { name: 'Me falta algo' }).click();
      await station.getByRole('button', { name: lacks }).click();
      await station.getByRole('button', { name: 'Seguir' }).click();
      await expect(heading(station, answer)).toBeVisible();
      const reason = `No confirmó que trae: ${lacks.toLowerCase()}.`;
      await expect(station.getByText(reason)).toBeVisible();
      await station.reload();
      await expect(heading(station, 'Escaneá tu carné')).toBeVisible();
    }
    // Nobody answers.
    await ask();
    await expect(heading(station, 'No pasa')).toBeVisible({ timeout: 35_000 });
    await expect(station.getByText('No confirmó que trae: arnés.')).toBeVisible();
    await expect(station.getByText('No confirmó que trae: guantes.')).toBeVisible();
    expect(problems).toEqual([]);

    // The manager adds what a position asks for.
    await page.evaluate(async (at) => {
      const call = async (path: string, method: string, body?: unknown) => {
        const response = await fetch(at + path, {
          method,
          headers: { 'content-type': 'application/json' },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        return response;
      };
      const catalog = (await (await call('/catalog', 'GET')).json()) as {
        positions: { id: string; name: string; equipmentIds: string[] }[];
      };
      const gloves = { name: 'Guantes', picture: 'gloves', lifeDays: 90, sized: false };
      const made = await call('/equipment', 'POST', { ...gloves, doTip: '', dontTip: '' });
      const { id } = (await made.json()) as { id: string };
      for (const { id: position, name, equipmentIds } of catalog.positions) {
        await call(`/positions/${position}`, 'PUT', { name, equipmentIds: [...equipmentIds, id] });
      }
    }, company.at('/api'));
    await page.goto(company.at('/ajustes/estacion'));
    await expect(page.getByText('Lo confirma la persona en la pantalla')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Agregar guantes' }).click();
    await expect(page.getByText('Agregado: guantes.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Si falta: guantes')).toHaveValue('warn');
    await expect(page.getByLabel('Si falta: casco')).toHaveValue('warn');
  } finally {
    await browser.close();
  }
});

test('keeps the pictures where the camera doubted or was wrong', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'It is a tall screen of its own');
  test.setTimeout(120_000);
  const ana = await company.person('Ana Solís Mora', {
    induction: '2099-01-01',
    helmet: '2099-01-01',
  });
  let doubts: string[] = [];
  let equipment = ['helmet'];
  const { browser, station, problems } = await open(page, (route) =>
    route.fulfill({
      json: { equipment, doubts, details: { person: [100, 50, 300, 450] } },
    }),
  );
  try {
    await page.goto(company.at('/ajustes/estacion'));
    const keeps = page.getByLabel('Guardar las fotos dudosas');
    await expect(keeps).not.toBeChecked();
    await keeps.click();
    await expect(page.getByText('Guardado.')).toBeVisible();
    await expect(keeps).toBeChecked();
    await expectNoOverflow(page);

    const kept: { why: string | null; saw: string | null; size: number }[] = [];
    await station.route('**/api/gate-access/people/*/training?*', async (route) => {
      expect(route.request().url()).toContain(ana.id);
      const { searchParams } = new URL(route.request().url());
      const size = route.request().postDataBuffer()?.length ?? 0;
      kept.push({ why: searchParams.get('why'), saw: searchParams.get('saw'), size });
      await route.fulfill({ status: 204 });
    });
    const accept = (training: boolean) =>
      changeList(station, (list) => ({
        ...list,
        checks: { ...list.checks, helmet: 'block' },
        people: list.people.map((one) => ({ ...one, training })),
      }));
    const ready = () => expect(heading(station, 'Escaneá tu carné')).toBeVisible();

    // Without the permission, not even the doubtful ones.
    doubts = ['helmet'];
    await accept(false);
    await read(station, ana.badge);
    await expect(heading(station, 'Pasa')).toBeVisible();
    await expect(station.getByText('La estación se equivocó')).toBeHidden();
    await ready();
    expect(kept).toHaveLength(0);

    await accept(true);
    await read(station, ana.badge);
    await expect(heading(station, 'Pasa')).toBeVisible();
    await ready();
    await expect.poll(() => kept).toMatchObject([{ why: 'doubt', saw: 'helmet' }]);
    expect(kept[0]?.size).toBeGreaterThan(1000);

    // When it was sure, only if someone says that it was wrong.
    doubts = [];
    await station.reload();
    await ready();
    await read(station, ana.badge);
    await expect(heading(station, 'Pasa')).toBeVisible();
    await ready();
    expect(kept).toHaveLength(1);
    await station.reload();
    await ready();
    await read(station, ana.badge);
    await station.getByRole('button', { name: 'La estación se equivocó' }).click();
    await expect(station.getByText('Gracias. Vamos a revisar esa foto.')).toBeVisible();
    await expectNoOverflow(station);
    await ready();
    await expect.poll(() => kept.at(-1)?.why).toBe('wrong');

    // Stopped by the camera. Someone checks it later: here it is only a doubt.
    equipment = [];
    await station.reload();
    await ready();
    await read(station, ana.badge);
    await expect(heading(station, 'No pasa')).toBeVisible({ timeout: 30_000 });
    await expect(
      station.getByText('Buscá a tu supervisor o pedí el equipo en la bodega.'),
    ).toBeVisible();
    await expect(station.getByText('Si ya lo traés puesto, escaneá otra vez.')).toBeVisible();
    await expectNoOverflow(station);
    // The next scan does not wait, and the picture of the one before is not lost.
    equipment = ['helmet'];
    await read(station, ana.badge);
    await expect.poll(() => kept.map(({ why }) => why)).toEqual(['doubt', 'wrong', 'doubt']);
    await expect(heading(station, 'Pasa')).toBeVisible();
    expect(problems).toEqual([]);
  } finally {
    await browser.close();
  }
});
