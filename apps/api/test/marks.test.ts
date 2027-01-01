import type { NestExpressApplication } from '@nestjs/platform-express';
import { trainingQueueSchema } from '@radarepp/schema';
import { drizzle } from 'drizzle-orm/node-postgres';
import { strFromU8, unzipSync } from 'fflate';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { createManager } from '../src/db/seed.js';
import { FilesService } from '../src/files/files.service.js';
import { groupOf } from '../src/gate/marks.service.js';
import { trainingKey } from '../src/gate/training.service.js';
import { Browser, testEnv } from './browser.js';
import { newPlant } from './plant.js';

const at = '/api/administration/training';
const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;
let platform: Browser;

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
  const email = `${randomUUID()}@radarepp.test`;
  await createManager(drizzle(owner), { name: 'Persona', email, password, administrator: true });
  platform = new Browser(await app.getUrl(), password);
  await platform.signIn(email);
  await platform.enroll();
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

/** A plant with a person, and a way to keep drawings of them. */
async function start() {
  const plant = await newPlant(app, owner);
  const person = await plant.person('Ana Mora', 'M');
  const add = async (who = person) => {
    const id = randomUUID();
    const drawing = await sharp({
      create: { width: 400, height: 800, channels: 3, background: '#9ab' },
    })
      .jpeg()
      .toBuffer();
    await app.get(FilesService).save(trainingKey(plant.id, id), drawing, 'image/jpeg');
    // Older than any other, so it is in the first turn.
    await owner.query(
      `insert into training_pictures (id, company_id, person_id, why, saw, created_at)
       values ($1, $2, $3, 'doubt', '["helmet"]', now() - interval '100 days')`,
      [id, plant.id, who],
    );
    return id;
  };
  const queue = async () => {
    const answer = await platform.send(at);
    const { pictures } = trainingQueueSchema.parse(await answer.json());
    return pictures.filter(({ companyId }) => companyId === plant.id);
  };
  const file = (id: string) => app.get(FilesService).read(trainingKey(plant.id, id));
  return { ...plant, ana: person, add, queue, file };
}

const helmet = { item: 'helmet', worn: true, box: [0.25, 0, 0.5, 0.2] };
const noGoggles = { item: 'goggles', worn: false, box: [0.3, 0.1, 0.4, 0.05] };

test('only who runs the platform sees, marks, discards or takes the pictures', async () => {
  const { id: company, browser, add, file } = await start();
  const id = await add();
  const stranger = new Browser(await app.getUrl(), password);
  const inside = new Browser(await app.getUrl(), password);
  const email = `${randomUUID()}@radarepp.test`;
  await createManager(drizzle(owner), { name: 'Persona', email, password, administrator: true });
  await inside.signIn(email);
  for (const [path, body, method] of [
    ['', undefined, 'GET'],
    ['/file', undefined, 'GET'],
    [`/${company}/${id}`, undefined, 'GET'],
    [`/${company}/${id}`, { marks: [helmet] }, 'PUT'],
    [`/${company}/${id}`, undefined, 'DELETE'],
  ] as const) {
    expect((await stranger.send(at + path, body, method)).status).toBe(401);
    // Of safety, with everything of its own plant.
    expect((await browser.send(at + path, body, method)).status).toBe(403);
    // Who runs the platform, before the second step.
    expect((await inside.send(at + path, body, method)).status).toBe(403);
  }
  expect((await file(id)).length).toBeGreaterThan(0);
});

test('the role of the platform counts the pictures and cannot read them', async () => {
  const client = new pg.Client({ connectionString: inject('adminUrl') });
  await client.connect();
  try {
    await expect(client.query('select * from training_pictures')).rejects.toMatchObject({
      code: '42501',
    });
    await expect(client.query('select * from training_counts()')).resolves.toBeDefined();
  } finally {
    await client.end();
  }
  const plant = new pg.Client({ connectionString: inject('appUrl') });
  await plant.connect();
  try {
    await expect(plant.query('select * from training_counts()')).rejects.toMatchObject({
      code: '42501',
    });
  } finally {
    await plant.end();
  }
});

test('marks a picture without saying who it is', async () => {
  const { id: company, add, queue } = await start();
  const id = await add();
  const [first] = await queue();
  expect(first).toMatchObject({ id, companyId: company, why: 'doubt', saw: ['helmet'] });
  expect(JSON.stringify(first)).not.toContain('Ana');
  const picture = await platform.send(`${at}/${company}/${id}`);
  expect(picture.headers.get('content-type')).toBe('image/jpeg');

  const mark = (marks: unknown, where = `${company}/${id}`) =>
    platform.send(`${at}/${where}`, { marks }, 'PUT').then(({ status }) => status);
  expect(await mark([])).toBe(400);
  expect(await mark([{ ...helmet, item: 'hat' }])).toBe(400);
  expect(await mark([{ ...helmet, box: [0.8, 0, 0.5, 0.2] }])).toBe(400);
  expect(await mark([{ ...helmet, box: [0.1, 0.1, 0, 0.2] }])).toBe(400);
  expect(await mark([helmet], `${(await start()).id}/${id}`)).toBe(404);
  expect(await queue()).toHaveLength(1);
  expect(await mark([helmet])).toBe(204);
  expect(await queue()).toEqual([]);
  expect(await mark([helmet, noGoggles])).toBe(204);
});

test('discarding erases the picture', async () => {
  const { id: company, add, queue, file } = await start();
  const id = await add();
  const discard = () => platform.send(`${at}/${company}/${id}`, undefined, 'DELETE');
  expect((await discard()).status).toBe(204);
  expect(await queue()).toEqual([]);
  await expect(file(id)).rejects.toThrow();
  expect((await discard()).status).toBe(404);
});

test('takes the marked ones, each person in one group, and nobody who left', async () => {
  const { id: company, ana, browser, add, person } = await start();
  const luis = await person('Luis Rojas', 'M');
  const [one, two, unmarked] = [await add(), await add(), await add()];
  const gone = await add(luis);
  for (const id of [one, two, gone]) {
    await platform.send(`${at}/${company}/${id}`, { marks: [helmet, noGoggles] }, 'PUT');
  }
  expect((await browser.send(`/api/people/${luis}/leave`, {})).status).toBeLessThan(300);

  const response = await platform.send(`${at}/file`);
  expect(response.headers.get('content-disposition')).toMatch(/radarepp-fotos-[\d-]+\.zip/);
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const names = Object.keys(files);
  const group = groupOf(ana);
  expect(names).toContain(`${group}/${one}.jpg`);
  expect(names).toContain(`${group}/${two}.jpg`);
  expect(names.join()).not.toContain(unmarked);
  expect(names.join()).not.toContain(gone);

  const list = JSON.parse(
    strFromU8(files[`${group}/_annotations.coco.json`] ?? new Uint8Array()),
  ) as {
    categories: { id: number; name: string }[];
    images: { id: number; file_name: string; width: number; height: number }[];
    annotations: { image_id: number; category_id: number; bbox: number[]; area: number }[];
  };
  const image = list.images.find(({ file_name: name }) => name === `${one}.jpg`);
  expect(image).toMatchObject({ width: 400, height: 800 });
  const boxes = list.annotations
    .filter(({ image_id: of }) => of === image?.id)
    .map((box) => [list.categories.find(({ id }) => id === box.category_id)?.name, box.bbox]);
  expect(boxes).toEqual([
    ['helmet', [100, 0, 200, 160]],
    ['no_goggle', [120, 80, 160, 40]],
  ]);
  const words = names.map((name) =>
    name.endsWith('.jpg') ? '' : strFromU8(files[name] ?? new Uint8Array()),
  );
  expect(words.join()).not.toMatch(/Ana|Luis|Mora/);
  expect(words.join()).toContain('BORRÁ ESTA COPIA A MÁS TARDAR EL');
});

test('shares the people among the three groups, always the same way', () => {
  const people = Array.from({ length: 2000 }, () => randomUUID());
  const total = (group: string) => people.filter((id) => groupOf(id) === group).length;
  expect(total('train') / 2000).toBeCloseTo(0.7, 1);
  expect(total('valid')).toBeGreaterThan(200);
  expect(total('test')).toBeGreaterThan(200);
  expect(people.map(groupOf)).toEqual(people.map(groupOf));
});
