import { pairingSchema } from '@radarepp/schema';
import { chromium, expect, type Page, test } from '@playwright/test';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { encode } from 'uqr';
import { cases, DAY } from '../../../packages/rules/test/cases.js';
import { readMail } from '../../api/test/mailbox.js';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

const LATER = '2099-01-01';
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function signIn(page: Page) {
  await page.goto('/');
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
}

/** The manager creates the code, and gets the address that is inside the QR. */
async function newCode(page: Page): Promise<string> {
  await page.goto('/ajustes/porteria/nuevo');
  await page.getByLabel('Nombre del puesto de control').fill('Portería principal');
  const answer = page.waitForResponse('**/api/gate-phones');
  await page.getByRole('button', { name: 'Crear el código' }).click();
  const { token } = pairingSchema.parse(await (await answer).json());
  await expect(page.getByAltText('Código para conectar el celular')).toBeVisible();
  await expectNoOverflow(page);
  return `/porteria#${token}`;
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
      const request = indexedDB.open('gate');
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
      'Ese código ya no sirve. Pedile otro al encargado.',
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
    await phone.getByRole('button', { name: 'Es la persona: entra' }).click();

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
    await page.goto('/hoy');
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
    await phone.getByRole('button', { name: 'El encargado dijo que pasa' }).click();
    await outside.setOffline(false);
    await expect(phone.getByText('Con señal', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('El encargado dijo que pasara')).toBeVisible();
  });

  await test.step('al desconectarlo, el celular borra todo', async () => {
    await page.goto('/ajustes/porteria');
    await page.getByRole('button', { name: 'Desconectar Portería principal' }).click();
    await page.getByRole('button', { name: 'Desconectar el celular' }).click();
    await expect(page.getByText('Portería principal quedó desconectado.')).toBeVisible();
    await expectNoOverflow(page);
    await phone.getByRole('button', { name: 'actualizar' }).click();
    await expect(phone.getByText('El encargado desconectó este celular.')).toBeVisible();
    expect(await kept(phone)).toEqual({ kept: 0, entries: 0 });
  });

  await outside.close();
  expect(problems).toEqual([]);
});

/** A video of a badge, for a browser that has no camera. */
function video(path: string, code: string) {
  const [width, height, scale] = [640, 480, 8];
  const { data } = encode(code, { border: 4 });
  const left = (width - data.length * scale) / 2;
  const top = (height - data.length * scale) / 2;
  const light = Buffer.alloc(width * height, 235);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = data[Math.floor((y - top) / scale)]?.[Math.floor((x - left) / scale)];
      if (dark) light[y * width + x] = 16;
    }
  }
  const frame = [Buffer.from('FRAME\n'), light, Buffer.alloc((width * height) / 2, 128)];
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`),
      ...Array.from({ length: 10 }, () => frame).flat(),
    ]),
  );
}

test('la cámara lee el carné', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Solo Chromium acepta un video en lugar de la cámara');
  const ana = await company.person('Ana Inventada', { induction: LATER, helmet: LATER });
  await signIn(page);
  const address = await newCode(page);
  const path = test.info().outputPath('carne.y4m');
  video(path, ana.badge);
  const { baseURL } = test.info().project.use;
  const camera = await chromium.launch({
    channel: 'chromium',
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${path}`,
    ],
  });
  try {
    const phone = await camera.newPage(baseURL ? { baseURL } : {});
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
    await phone.getByRole('button', { name: 'Es la persona: entra' }).click();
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
