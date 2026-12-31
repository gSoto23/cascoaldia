import type { NestExpressApplication } from '@nestjs/platform-express';
import { accountCopiesSchema } from '@radarepp/schema';
import { strFromU8, unzipSync } from 'fflate';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { leftOut, topics } from '../src/copies/copies.service.js';
import { Browser, testEnv } from './browser.js';
import { newPlant, type Plant } from './plant.js';

const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

async function take({ browser }: Plant) {
  const response = await browser.send('/api/account-copies/file');
  expect(response.status).toBe(200);
  expect(response.headers.get('content-disposition')).toMatch(
    /^attachment; filename=copia-planta-inventada-[\d-]+\.zip$/,
  );
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  /** All the text of the spreadsheet of a topic. */
  const sheet = (name: string) => {
    const file = files[`datos/${name}.xlsx`];
    if (!file) throw new Error(`There is no ${name}`);
    return strFromU8(unzipSync(file)['xl/worksheets/sheet2.xml'] ?? new Uint8Array());
  };
  return { files, names: Object.keys(files), sheet };
}

const listed = async ({ browser }: Plant) =>
  accountCopiesSchema.parse(await (await browser.send('/api/account-copies')).json()).copies;

test('every table is in the copy, or says why not', async () => {
  const { rows } = await owner.query<{ name: string }>(
    `select relname as name from pg_class
     where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`,
  );
  const covered = [...topics.flatMap(({ tables }) => tables), ...Object.keys(leftOut)];
  expect(covered.sort()).toEqual(rows.map(({ name }) => name).sort());
});

test('brings what the account keeps, only its own, and never a key', async () => {
  const [plant, other] = [await newPlant(app, owner), await newPlant(app, owner)];
  const ana = await plant.person('Ana Mora', 'M');
  await plant.person('Luis Araya', '');
  await other.person('Persona Ajena', '');
  await plant.deliver(ana, [plant.helmet, plant.gloves]);
  await plant.browser.send(`/api/people/${ana}/induction-link`, {});

  const { files, names, sheet } = await take(plant);
  expect(sheet('Usuarios')).toContain('Ana Mora');
  expect(sheet('Usuarios')).toContain('Luis Araya');
  expect(sheet('Puestos')).toContain('Casco\nGuantes');
  expect(sheet('Administradores')).toContain('Karla Méndez');
  // The sheet says which file is the signature, and the file is there.
  const signature = names.find((name) => name.startsWith('firmas/')) ?? '';
  expect(signature).toMatch(/ana-mora-[\da-f-]{36}\.png$/);
  expect(sheet('Entregas')).toContain(signature);
  expect(
    Buffer.from(files[signature] ?? [])
      .subarray(1, 4)
      .toString(),
  ).toBe('PNG');
  expect(names).toContain('LEEME.txt');

  const everything = names
    .flatMap((name) =>
      name.endsWith('.xlsx') ? Object.values(unzipSync(files[name] ?? new Uint8Array())) : [],
    )
    .map((file) => strFromU8(file))
    .join('\n');
  expect(everything).not.toContain('Persona Ajena');
  const { rows: keys } = await owner.query<{ key: string }>(
    'select token_hash as key from induction_links where company_id = $1',
    [plant.id],
  );
  expect(keys).toHaveLength(1);
  expect(everything).not.toContain(keys[0]?.key);

  expect(await listed(plant)).toMatchObject([{ takenBy: 'Karla Méndez' }]);
  expect(await listed(other)).toEqual([]);
});

test('a long topic goes on in another file, and a lost file is told', async () => {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  await owner.query(
    `insert into deliveries (company_id, id, person_id, delivered_on, delivered_by, signature)
     values ($1, gen_random_uuid(), $2, '2026-01-01', 'Karla Méndez', 'no/existe.png')`,
    [plant.id, ana],
  );
  await owner.query(
    `insert into gate_phones (company_id, id, name, token_hash, expires_at, created_by)
     values ($1::uuid, $1::uuid, 'Portería', $1::text, now(), 'Karla Méndez')`,
    [plant.id],
  );
  await owner.query(
    `insert into gate_entries
       (company_id, id, phone_id, person_id, passed, reasons, scanned_at, list_made_at)
     select $1, gen_random_uuid(), $1, $2, true, '[]', now() - n * interval '1 minute', now()
     from generate_series(1, 5001) n`,
    [plant.id, ana],
  );
  const { files, names, sheet } = await take(plant);
  const rows = (name: string) => sheet(name).split('<row>').length - 2;
  expect([rows('Ingresos'), rows('Ingresos 2')]).toEqual([5000, 1]);
  expect(names).not.toContain('datos/Ingresos 3.xlsx');
  expect(strFromU8(files['NO SE PUDIERON LEER.txt'] ?? new Uint8Array())).toContain('ana-mora');
});

test('one at a time for each account, and someone who leaves lets go of it', async () => {
  const plant = await newPlant(app, owner);
  const path = '/api/account-copies/file';
  const all = await Promise.all([1, 2, 3].map(() => plant.browser.send(path)));
  const right = all.filter(({ status }) => status === 200);
  expect(right.length).toBeGreaterThan(0);
  expect(all.every(({ status }) => status === 200 || status === 409)).toBe(true);
  for (const response of all) await response.body?.cancel();
  await expect
    .poll(async () => {
      const again = await plant.browser.send(path);
      await again.arrayBuffer();
      return again.status;
    })
    .toBe(200);
});

test('only for who manages safety', async () => {
  const plant = await newPlant(app, owner);
  const stranger = new Browser(await app.getUrl(), '', plant.id);
  for (const path of ['/api/account-copies', '/api/account-copies/file']) {
    expect((await stranger.send(path)).status).toBe(401);
  }
  await owner.query(`update managers set role = 'warehouse' where company_id = $1`, [plant.id]);
  for (const path of ['/api/account-copies', '/api/account-copies/file']) {
    expect((await plant.browser.send(path)).status).toBe(403);
  }
  const { rowCount } = await owner.query('select 1 from account_copies where company_id = $1', [
    plant.id,
  ]);
  expect(rowCount).toBe(0);
});
