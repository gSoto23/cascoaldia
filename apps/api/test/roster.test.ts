import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  badgeOwnerSchema,
  badgesSchema,
  PAGE,
  type RosterQuery,
  rosterSchema,
} from '@radarepp/schema';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { testEnv } from './browser.js';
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

const read = async (plant: Plant, query: Partial<Record<keyof RosterQuery, string>> = {}) =>
  rosterSchema.parse(
    await (await plant.browser.send(`/api/people?${new URLSearchParams(query).toString()}`)).json(),
  );
const names = async (plant: Plant, query?: Parameters<typeof read>[1]) =>
  (await read(plant, query)).people.map(({ name }) => name);

/** Many at once, without asking for each one. */
const crowd = (plant: Plant, count: number) =>
  owner.query(
    `insert into people (company_id, employee_number, name, position_id, badge_code)
     select $1, (300000000 + n)::text, 'Persona ' || lpad(n::text, 3, '0'), $2,
       gen_random_uuid()::text from generate_series(1, $3::int) n`,
    [plant.id, plant.position, count],
  );

test('a big plant arrives by pages, without repeating or losing anyone', async () => {
  const plant = await newPlant(app, owner);
  await crowd(plant, PAGE * 2 + 5);
  const pages = [];
  for (const page of ['1', '2', '3']) pages.push(await read(plant, { page }));
  expect(pages.map(({ people }) => people.length)).toEqual([PAGE, PAGE, 5]);
  const all = pages.flatMap(({ people }) => people.map(({ id }) => id));
  expect(new Set(all).size).toBe(PAGE * 2 + 5);
  // The numbers are of everyone, whatever the page.
  for (const one of pages) {
    expect(one).toMatchObject({ total: 105, found: 105, ready: 0, counts: { missing: 105 } });
  }
  // Someone left while the last page was open.
  expect(await read(plant, { page: '9' })).toMatchObject({ page: 3 });
  expect(await read(plant, { search: 'persona 007', page: '3' })).toMatchObject({
    page: 1,
    found: 1,
    inView: 105,
    total: 105,
  });
  for (const wrong of ['page=0', 'page=dos', 'size=51', 'state=otro', 'position=x', 'view=x']) {
    expect((await plant.browser.send(`/api/people?${wrong}`)).status).toBe(400);
  }
});

test('finds by name without accents, by position and by cédula', async () => {
  const plant = await newPlant(app, owner);
  await plant.person('Óscar Núñez', 'M');
  await plant.person('Ana Mora', 'M');
  expect(await names(plant)).toEqual(['Ana Mora', 'Óscar Núñez']);
  expect(await names(plant, { search: 'NUNEZ' })).toEqual(['Óscar Núñez']);
  expect(await names(plant, { search: 'bodega' })).toHaveLength(2);
  expect(await names(plant, { search: '1-9999-0002' })).toEqual(['Ana Mora']);
  expect(await names(plant, { search: '199990002' })).toEqual(['Ana Mora']);
  expect(await names(plant, { position: randomUUID() })).toEqual([]);
});

test('who lacks something is delivered first, and leaves that list when nothing is missing', async () => {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  const beto = await plant.person('Beto Vega', 'M');
  await plant.person('Carla Soto', 'M');
  await plant.deliver(ana, [plant.helmet, plant.gloves]);
  await plant.deliver(beto, [plant.helmet]);
  expect(await names(plant, { view: 'deliver' })).toEqual(['Beto Vega', 'Carla Soto', 'Ana Mora']);
  expect(await names(plant, { state: 'missing' })).toEqual(['Beto Vega', 'Carla Soto']);
  expect(await names(plant, { lacking: plant.helmet })).toEqual(['Carla Soto']);
  // Nobody has the induction, so everyone waits for the manager.
  expect(await read(plant, { view: 'pending', size: '2' })).toMatchObject({ inView: 3, found: 3 });
});

test('a badge finds only its owner, in its own company and while they work here', async () => {
  const [plant, other] = [await newPlant(app, owner), await newPlant(app, owner)];
  const ana = await plant.person('Ana Mora', 'M');
  const { people } = badgesSchema.parse(
    await (await plant.browser.send('/api/people/badges')).json(),
  );
  expect(people).toMatchObject([{ id: ana, position: 'Bodega' }]);
  const code = people[0]?.badgeCode ?? '';
  const ask = async ({ browser }: Plant) =>
    badgeOwnerSchema.parse(await (await browser.send('/api/people/badge', { code })).json()).owner;
  expect(await ask(plant)).toEqual({
    id: ana,
    name: 'Ana Mora',
    kind: 'plant',
  });
  expect(await ask(other)).toBeNull();
  await plant.browser.send(`/api/people/${ana}/leave`, {});
  expect(await ask(plant)).toBeNull();
});

test('every table that is read by company has an index that starts with it', async () => {
  // These are looked up by the person, the user or the secret of a link.
  const byKey = [
    'contractor_links',
    'face_permissions',
    'induction_links',
    'managers',
    'worker_phones',
    'worker_pins',
    'worker_terms',
  ];
  const { rows } = await owner.query<{ name: string }>(
    `select t.relname as name from pg_class t
     join pg_namespace n on n.oid = t.relnamespace and n.nspname = 'public'
     join pg_attribute a on a.attrelid = t.oid and a.attname = 'company_id'
     where t.relkind = 'r' and not exists (select 1 from pg_index i
       where i.indrelid = t.oid and i.indkey[0] = a.attnum and i.indpred is null)`,
  );
  expect(rows.map(({ name }) => name).sort()).toEqual(byKey);
});
