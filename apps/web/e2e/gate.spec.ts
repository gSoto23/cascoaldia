import { pairingSchema } from '@radarepp/schema';
import { expect, type Page, test } from '@playwright/test';
import { readFileSync, rmSync } from 'node:fs';
import { cases, DAY } from '../../../packages/rules/test/cases.js';
import { readMail } from '../../api/test/mailbox.js';
import { enterPassword, expectNoOverflow, newCompany, seeing, video, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

const LATER = '2099-01-01';
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function signIn(page: Page) {
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
}

/** The manager creates the code, and gets the address that is inside the QR. */
async function newCode(page: Page): Promise<string> {
  await page.goto(company.at('/ajustes/porteria/nuevo'));
  await page.getByLabel('Nombre del puesto de control').fill('Portería principal');
  const answer = page.waitForResponse('**/api/gate-phones');
  await page.getByRole('button', { name: 'Crear el código' }).click();
  const { token } = pairingSchema.parse(await (await answer).json());
  await expect(page.getByAltText('Código para conectar el celular')).toBeVisible();
  await expectNoOverflow(page);
  return company.at(`/porteria#${token}`);
}

async function connect(phone: Page, address: string) {
  await phone.goto(address);
  await phone.getByRole('button', { name: 'Conectar' }).click();
  await expect(heading(phone, 'Elegí un PIN')).toBeVisible();
  await expectNoOverflow(phone);
  await phone.getByLabel('PIN de 4 números').fill('2580');
  await phone.getByLabel('Repetilo').fill('2580');
  await phone.getByRole('button', { name: 'Guardar el PIN' }).click();
  await expect(heading(phone, 'Portería principal')).toBeVisible();
  await expect(phone.getByText('Lista de ahora')).toBeVisible();
}

/** Like a USB reader: it types the code and presses Enter. */
async function read(phone: Page, badge: string) {
  await phone.keyboard.type(badge);
  await phone.keyboard.press('Enter');
}

/** What the phone keeps, or a change to its list. */
const kept = (phone: Page, hoursAgo = 0) =>
  phone.evaluate(async (hours) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open(`gate/${location.pathname.split('/')[1] ?? ''}`);
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    const done = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve) => {
        request.onsuccess = () => {
          resolve(request.result);
        };
      });
    const table = (name: string) => db.transaction(name, 'readwrite').objectStore(name);
    if (hours > 0) {
      const list = (await done(table('kept').get('list'))) as { madeAt: string };
      list.madeAt = new Date(Date.parse(list.madeAt) - hours * 3_600_000).toISOString();
      await done(table('kept').put(list, 'list'));
    }
    const counts = {
      kept: await done(table('kept').count()),
      entries: await done(table('entries').count()),
    };
    db.close();
    return counts;
  }, hoursAgo);

test('la portería trabaja en modo avión, y al volver la señal envía todo una sola vez', async ({
  page,
  browser,
}) => {
  test.slow();
  const problems = watch(page);
  const ana = await company.person('Ana Inventada', { induction: LATER, helmet: LATER });
  const beto = await company.person('Beto Inventado', { induction: '2026-01-02' });
  await signIn(page);
  // The guard has another phone, without any session.
  const outside = await browser.newContext(test.info().project.use);
  const phone = await outside.newPage();

  await test.step('el celular se conecta con el código, una sola vez', async () => {
    const address = await newCode(page);
    await connect(phone, address);
    await expectNoOverflow(phone);
    expect(phone.url()).not.toContain('#');
    const other = await outside.newPage();
    await other.goto(address);
    await other.getByRole('button', { name: 'Conectar' }).click();
    await expect(other.getByRole('alert')).toHaveText(
      'Ese código ya no sirve. Pedile otro al administrador.',
    );
    await other.close();
  });

  await test.step('sin señal se abre, pide el PIN y decide', async () => {
    await phone.evaluate(() => navigator.serviceWorker.ready);
    await outside.setOffline(true);
    await phone.reload();
    await phone.getByLabel('PIN').fill('0000');
    await phone.getByRole('button', { name: 'Abrir' }).click();
    await expect(phone.getByRole('alert')).toHaveText('Ese no es el PIN.');
    await phone.getByLabel('PIN').fill('2580');
    await phone.getByRole('button', { name: 'Abrir' }).click();
    await expect(phone.getByText('Sin señal: seguí escaneando')).toBeVisible();

    await read(phone, ana.badge);
    await expect(heading(phone, 'Pasa')).toBeVisible();
    await expect(heading(phone, 'Ana Inventada')).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Es la persona y lo trae: entra' }).click();

    await read(phone, beto.badge);
    await expect(heading(phone, 'No pasa')).toBeVisible();
    await expect(phone.getByRole('listitem')).toHaveText([
      'Se le venció la inducción.',
      'Le falta: casco.',
    ]);
    await expectNoOverflow(phone);

    // Without touching the screen, the next one takes its place.
    await read(phone, 'un-carne-que-no-existe');
    await expect(phone.getByText('Este carné no está en la lista.')).toBeVisible();
    await phone.getByRole('button', { name: 'Siguiente' }).click();

    await read(phone, ana.badge);
    await phone.getByRole('button', { name: 'No es la persona de la foto' }).click();
    await expect(heading(phone, 'No pasa')).toBeVisible();
    await phone.getByRole('button', { name: 'Siguiente' }).click();
    await expect(phone.getByText('4 por enviar')).toBeVisible();
  });

  await test.step('la respuesta se pierde, se envía otra vez y queda una sola', async () => {
    // The server gets them, but the phone never knows, however many times it tries by itself.
    await phone.evaluate(() => {
      const real = window.fetch.bind(window);
      addEventListener('answers', () => (window.fetch = real), { once: true });
      window.fetch = async (request, options) => {
        const response = await real(request, options);
        if (!response.url.endsWith('/entries')) return response;
        document.title = 'lost';
        throw new TypeError('The answer got lost');
      };
    });
    await outside.setOffline(false);
    await expect(phone).toHaveTitle('lost');
    expect((await company.entries()).length).toBe(4);
    expect((await kept(phone)).entries).toBe(4);
    await phone.evaluate(() => dispatchEvent(new Event('answers')));
    await phone.getByRole('button', { name: 'actualizar' }).click();
    await expect(phone.getByText('Con señal', { exact: true })).toBeVisible();
    expect((await kept(phone)).entries).toBe(0);
    expect((await company.entries()).length).toBe(4);
  });

  await test.step('la encargada lo ve, y le llega un aviso', async () => {
    await page.goto(company.at('/hoy'));
    await page.getByRole('link', { name: 'No pasaron hoy' }).click();
    await expect(heading(page, 'Ingresos')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Todos 4' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'No pasaron 3' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(3);
    await expect(page.getByText('No es la persona del carné.')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Pasaron 1', exact: true }).click();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
    const mailUrl = `http://localhost:${process.env.MAIL_PORT ?? ''}`;
    await expect.poll(async () => (await readMail(mailUrl, company.email)).length).toBe(1);
  });

  await test.step('con una lista de más de un día, decide el encargado', async () => {
    await outside.setOffline(true);
    await kept(phone, 30);
    await phone.reload();
    await phone.getByLabel('PIN').fill('2580');
    await phone.getByRole('button', { name: 'Abrir' }).click();
    await expect(phone.getByText('La lista tiene 30 horas.')).toBeVisible();
    await expectNoOverflow(phone);
    await read(phone, ana.badge);
    await expect(heading(phone, 'Confirmá')).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'El administrador dijo que pasa' }).click();
    await outside.setOffline(false);
    await expect(phone.getByText('Con señal', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('El administrador dijo que pasara')).toBeVisible();
  });

  await test.step('al desconectarlo, el celular borra todo', async () => {
    await page.goto(company.at('/ajustes/porteria'));
    await page.getByRole('button', { name: 'Desconectar Portería principal' }).click();
    await page.getByRole('button', { name: 'Desconectar el celular' }).click();
    await expect(page.getByText('Portería principal quedó desconectado.')).toBeVisible();
    await expectNoOverflow(page);
    await phone.getByRole('button', { name: 'actualizar' }).click();
    await expect(phone.getByText('El administrador desconectó este celular.')).toBeVisible();
    expect(await kept(phone)).toEqual({ kept: 0, entries: 0 });
  });

  await outside.close();
  expect(problems).toEqual([]);
});

test('la cámara lee el carné', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Solo Chromium acepta un video en lugar de la cámara');
  const ana = await company.person('Ana Inventada', { induction: LATER, helmet: LATER });
  await signIn(page);
  const address = await newCode(page);
  const path = test.info().outputPath('carne.y4m');
  video(path, ana.badge);
  const camera = await seeing(path);
  try {
    const phone = await camera.newPage();
    const problems = watch(phone);
    await phone.goto(address);
    await phone.getByRole('button', { name: 'Conectar' }).click();
    await phone.getByLabel('PIN de 4 números').fill('2580');
    await phone.getByLabel('Repetilo').fill('2580');
    await phone.getByRole('button', { name: 'Guardar el PIN' }).click();
    await expect(heading(phone, 'Pasa')).toBeVisible();
    await expect(heading(phone, 'Ana Inventada')).toBeVisible();
    // The badge stays in front of the camera, and it is still one entry.
    expect((await kept(phone)).entries).toBe(1);
    await phone.getByRole('button', { name: 'Es la persona y lo trae: entra' }).click();
    await expect(heading(phone, 'Portería principal')).toBeVisible();
    await expect.poll(async () => (await kept(phone)).entries).toBe(0);
    expect(problems).toEqual([]);
  } finally {
    await camera.close();
    rmSync(path);
  }
});

test('la regla decide igual en el navegador del celular', async ({ page }) => {
  const rule = readFileSync('packages/rules/dist/index.js', 'utf8');
  await page.addScriptTag({ type: 'module', content: `${rule}\nwindow.decide = decide;` });
  const decided = await page.evaluate(
    ({ subjects, day }) => {
      const { decide } = window as unknown as {
        decide: (subject: unknown, day: string) => unknown;
      };
      return subjects.map((subject) => decide(subject, day));
    },
    { subjects: cases.map(({ subject }) => subject), day: DAY },
  );
  expect(decided).toEqual(cases.map(({ reasons }) => ({ passes: reasons.length === 0, reasons })));
});

test('the guard looks at the equipment that the phone says', async ({ page, browser }) => {
  test.slow();
  const ana = await company.person('Ana Inventada', { induction: LATER, helmet: LATER });
  await signIn(page);
  const outside = await browser.newContext(test.info().project.use);
  const phone = await outside.newPage();
  const problems = watch(phone);
  await connect(phone, await newCode(page));
  const checks = phone.getByRole('list', { name: 'Equipo por revisar' });

  await read(phone, ana.badge);
  await expect(checks.getByRole('listitem')).toHaveText(['Casco']);
  await expectNoOverflow(phone);
  await phone.getByRole('button', { name: 'Le falta equipo' }).click();
  await expect(phone.getByRole('button', { name: 'Entra con aviso' })).toBeDisabled();
  await checks.getByRole('button', { name: 'Casco' }).click();
  await expectNoOverflow(phone);
  await phone.getByRole('button', { name: 'Entra con aviso' }).click();
  await expect(heading(phone, 'Portería principal')).toBeVisible();

  // A scan while something else is being sent does not leave before the guard decides.
  await phone.route('**/gate-access/list', async (route) => {
    await phone.waitForTimeout(1500);
    await route.continue();
  });
  await phone.getByRole('button', { name: 'actualizar' }).click();
  await phone.evaluate(() => dispatchEvent(new Event('online')));
  await read(phone, ana.badge);
  await phone.waitForTimeout(3500);
  await phone.getByRole('button', { name: 'No es la persona de la foto' }).click();
  await phone.getByRole('button', { name: 'Siguiente' }).click();
  await phone.unroute('**/gate-access/list');
  await expect(async () => {
    await page.goto(company.at('/ingresos'));
    await expect(page.getByText('No es la persona del carné.')).toBeVisible({ timeout: 2000 });
  }).toPass();

  // What the plant made obligatory does not enter.
  await page.goto(company.at('/ajustes/estacion'));
  await page.getByLabel('Si falta: casco').selectOption('Si falta, no pasa');
  await expect(page.getByText('Guardado.')).toBeVisible();
  await phone.getByRole('button', { name: 'actualizar' }).click();
  await expect(async () => {
    await read(phone, ana.badge);
    await expect(phone.getByText('Obligatorio')).toBeVisible({ timeout: 2000 });
  }).toPass();
  await phone.getByRole('button', { name: 'Le falta equipo' }).click();
  await checks.getByRole('button', { name: 'Casco' }).click();
  await expect(phone.getByRole('button', { name: 'Entra con aviso' })).toBeHidden();
  await phone.getByRole('button', { name: 'No entra' }).click();
  await expect(heading(phone, 'Portería principal')).toBeVisible();

  await expect(async () => {
    await page.goto(company.at('/ingresos'));
    await expect(page.getByLabel('Pasó con aviso')).toBeVisible({ timeout: 2000 });
    await expect(page.getByLabel('No pasó', { exact: true })).toHaveCount(2, { timeout: 2000 });
  }).toPass();
  await expect(page.getByText('No traía puesto: casco.')).toHaveCount(2);
  await outside.close();
  expect(problems).toEqual([]);
});

test('who the station stopped is checked once, with the phone', async ({ page, browser }) => {
  const ana = await company.person('Ana Inventada', { induction: LATER, helmet: LATER });
  await signIn(page);
  const outside = await browser.newContext(test.info().project.use);
  const phone = await outside.newPage();
  const problems = watch(phone);
  await connect(phone, await newCode(page));
  // A station that stopped Ana, without its screen.
  await page.evaluate(
    async ({ api, personId }) => {
      const call = async (path: string, body: unknown, token?: string) => {
        const response = await fetch(api + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(token && { 'x-link': token }) },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        return response;
      };
      const read = async (response: Response) =>
        ((await response.json()) as { token: string }).token;
      const code = await read(await call('/gate-phones', { name: 'Estación norte' }));
      const token = await read(await call('/gate-connect', {}, code));
      const now = new Date().toISOString();
      const reasons = [{ code: 'equipment_not_seen', name: 'Casco' }];
      const entry = { id: crypto.randomUUID(), personId, passed: false, reasons };
      const entries = [{ ...entry, scannedAt: now, listMadeAt: now }];
      await call('/gate-access/entries', { entries }, token);
    },
    { api: company.at('/api'), personId: ana.id },
  );
  await page.goto(company.at('/hoy'));
  await page.getByRole('link', { name: 'Detenidos en la estación 1' }).click();
  await expect(page.getByText('La cámara no vio: casco.')).toBeVisible();
  await expectNoOverflow(page);

  await read(phone, ana.badge);
  await expect(phone.getByText('La estación no dejó pasar a esta persona.')).toBeVisible();
  await phone.getByLabel('La estación se equivocó: sí cumplía').check();
  await expectNoOverflow(phone);
  await phone.getByRole('button', { name: 'Es la persona y lo trae: entra' }).click();
  await expect(heading(phone, 'Portería principal')).toBeVisible();

  // Ready for everybody, with who did it.
  await expect(async () => {
    await page.reload();
    await expect(page.getByText('Lo revisó Portería principal')).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(page.getByText('Nadie espera una revisión.')).toBeVisible();
  await outside.close();
  expect(problems).toEqual([]);
});
