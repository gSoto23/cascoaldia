import { orderSchema, ordersSchema } from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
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

const read = async (plant: Plant, days = 30) =>
  ordersSchema.parse(await (await plant.browser.send(`/api/orders?days=${days}`)).json());

/** `Guantes M: 2 (1)` is two people to order for, and one already ordered. */
const needs = async (plant: Plant, days?: number) =>
  (await read(plant, days)).needs
    .flatMap(({ name, sizes }) =>
      sizes.map(({ size, needed, ordered }) => `${name} ${size}: ${needed} (${ordered})`),
    )
    .sort();

const order = (plant: Plant, items: unknown[], days = 30, id: string = randomUUID()) =>
  plant.browser.send('/api/orders', { id, days, items });

test('counts who lacks each thing, and separates by size only what is bought by size', async () => {
  const plant = await newPlant(app, owner);
  const [ana] = [await plant.person('Ana Mora', 'M'), await plant.person('Luis Vega', 'M')];
  await plant.person('Sofía Castro', 'S');
  expect(await needs(plant)).toEqual(['Casco : 3 (0)', 'Guantes M: 2 (0)', 'Guantes S: 1 (0)']);

  await plant.deliver(ana, [plant.helmet, plant.gloves]);
  // The gloves last 60 days: they are not needed in 30, and they are in 60.
  expect(await needs(plant, 0)).toEqual(['Casco : 2 (0)', 'Guantes M: 1 (0)', 'Guantes S: 1 (0)']);
  expect(await needs(plant, 60)).toEqual(['Casco : 2 (0)', 'Guantes M: 2 (0)', 'Guantes S: 1 (0)']);
});

test('whoever has no size is named apart, and is not ordered until it is known', async () => {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', '');
  await plant.person('Luis Vega', 'M');
  expect(await needs(plant)).toEqual(['Casco : 2 (0)', 'Guantes M: 1 (0)']);
  const before = await read(plant);
  expect(before.unsized).toEqual([{ id: ana, name: 'Ana Mora', kinds: ['gloves'] }]);
  expect(before.needs.map(({ name, unsized }) => [name, unsized])).toEqual([
    ['Casco', 0],
    ['Guantes', 1],
  ]);

  await owner.query(`update people set sizes = '{"clothes":"S","gloves":"L"}' where id = $1`, [
    ana,
  ]);
  expect(await needs(plant)).toEqual(['Casco : 2 (0)', 'Guantes L: 1 (0)', 'Guantes M: 1 (0)']);
  expect((await read(plant)).unsized).toEqual([]);

  // What was ordered before it was bought by size is still on its way.
  await order(plant, [{ equipmentId: plant.gloves, size: 'L', quantity: 1 }]);
  await owner.query(`update people set sizes = '{}' where id = $1`, [ana]);
  expect(await needs(plant)).toEqual(['Casco : 2 (0)', 'Guantes : 0 (1)', 'Guantes M: 1 (0)']);
  expect((await read(plant)).unsized).toEqual([]);
});

test('contractors bring their own, and who left needs nothing', async () => {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  await owner.query(
    `insert into people (company_id, kind, name, position_id, badge_code)
     values ($1, 'contractor', 'Esteban Vargas', $2, $3)`,
    [plant.id, plant.position, randomUUID()],
  );
  expect(await needs(plant)).toEqual(['Casco : 1 (0)', 'Guantes M: 1 (0)']);
  await plant.browser.send(`/api/people/${ana}/leave`, {});
  expect(await needs(plant)).toEqual([]);
});

test('what was ordered is not asked for again until it is handed out and expires', async () => {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  const gloves = { equipmentId: plant.gloves, size: 'M', quantity: 1 };
  expect((await order(plant, [gloves])).status).toBe(204);
  expect(await needs(plant)).toEqual(['Casco : 1 (0)', 'Guantes M: 0 (1)']);

  await plant.deliver(ana, [plant.gloves]);
  expect(await needs(plant)).toEqual(['Casco : 1 (0)']);
  // The same order does not cover the next ones.
  expect(await needs(plant, 60)).toEqual(['Casco : 1 (0)', 'Guantes M: 1 (0)']);
});

test('ordering less leaves the rest in the list, and the one who lacks it goes first', async () => {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  const luis = await plant.person('Luis Vega', 'M');
  await plant.deliver(ana, [plant.gloves]);
  await order(plant, [{ equipmentId: plant.gloves, size: 'M', quantity: 1 }], 60);
  expect(await needs(plant, 60)).toEqual(['Casco : 2 (0)', 'Guantes M: 1 (1)']);
  const { rows } = await owner.query('select person_id from order_people where company_id = $1', [
    plant.id,
  ]);
  expect(rows).toEqual([{ person_id: luis }]);
});

test('ordering more than what is needed is fine, and stays as it was ordered', async () => {
  const plant = await newPlant(app, owner);
  await plant.person('Ana Mora', 'M');
  const id = randomUUID();
  const items = [
    { equipmentId: plant.gloves, size: 'M', quantity: 12 },
    { equipmentId: plant.helmet, size: '', quantity: 5 },
  ];
  await order(plant, items, 30, id);
  await owner.query(`update equipment set name = 'Otro nombre' where id = $1`, [plant.gloves]);
  const saved = orderSchema.parse(await (await plant.browser.send(`/api/orders/${id}`)).json());
  expect(saved).toMatchObject({
    orderedBy: 'Karla Méndez',
    cancelled: false,
    items: [
      { name: 'Casco', size: '', quantity: 5 },
      { name: 'Guantes', size: 'M', quantity: 12 },
    ],
  });
});

test('sent twice it is saved once, and cancelled its people go back to the list', async () => {
  const plant = await newPlant(app, owner);
  await plant.person('Ana Mora', 'M');
  const id = randomUUID();
  const items = [{ equipmentId: plant.helmet, size: '', quantity: 1 }];
  expect((await order(plant, items, 30, id)).status).toBe(204);
  expect((await order(plant, items, 30, id)).status).toBe(204);
  expect((await read(plant)).orders).toHaveLength(1);

  expect((await plant.browser.send(`/api/orders/${id}/cancel`, {})).status).toBe(204);
  expect(await needs(plant)).toEqual(['Casco : 1 (0)', 'Guantes M: 1 (0)']);
  expect((await read(plant)).orders).toMatchObject([{ id, cancelled: true }]);
});

test('refuses what makes no sense, and what belongs to another company', async () => {
  const [plant, other] = [await newPlant(app, owner), await newPlant(app, owner)];
  const gloves = { equipmentId: plant.gloves, size: 'M', quantity: 1 };
  for (const items of [
    [],
    [{ ...gloves, quantity: 0 }],
    [gloves, gloves],
    [{ ...gloves, equipmentId: other.gloves }],
  ]) {
    expect((await order(plant, items)).status).toBe(400);
  }
  expect((await plant.browser.send('/api/orders?days=7')).status).toBe(400);

  const id = randomUUID();
  await order(other, [{ ...gloves, equipmentId: other.gloves }], 30, id);
  expect((await plant.browser.send(`/api/orders/${id}`)).status).toBe(404);
  expect((await plant.browser.send(`/api/orders/${id}/cancel`, {})).status).toBe(404);
  expect((await read(other)).orders).toMatchObject([{ cancelled: false }]);
});

test('what a worker asks to replace is needed today, until it is ordered or handed out', async () => {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  await plant.deliver(ana, [plant.helmet, plant.gloves]);
  expect(await needs(plant, 0)).toEqual([]);
  const ask = (equipmentId: string, reason: string) =>
    owner.query(
      `insert into replacements (company_id, person_id, equipment_id, reason)
       values ($1, $2, $3, $4)`,
      [plant.id, ana, equipmentId, reason],
    );
  await ask(plant.helmet, 'broken');
  expect(await needs(plant, 0)).toEqual(['Casco : 1 (0)']);
  expect((await read(plant)).replacements).toMatchObject([
    {
      person: { id: ana, name: 'Ana Mora' },
      equipment: { id: plant.helmet, name: 'Casco' },
      reason: 'broken',
      ordered: false,
    },
  ]);

  await order(plant, [{ equipmentId: plant.helmet, size: '', quantity: 1 }], 0);
  expect(await needs(plant, 0)).toEqual(['Casco : 0 (1)']);
  expect((await read(plant)).replacements).toMatchObject([{ ordered: true }]);

  await plant.deliver(ana, [plant.helmet]);
  expect(await needs(plant, 0)).toEqual([]);
  expect((await read(plant)).replacements).toEqual([]);

  // Nobody of another position, and nobody who left.
  await ask(plant.gloves, 'lost');
  await plant.browser.send(`/api/people/${ana}/leave`, {});
  expect((await read(plant)).replacements).toEqual([]);
});
