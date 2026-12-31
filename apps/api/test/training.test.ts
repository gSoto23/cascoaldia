import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  connectionSchema,
  gateListSchema,
  LINK_HEADER,
  linkSchema,
  pairingSchema,
  phoneTokenSchema,
  stationStateSchema,
  TERMS_VERSION,
  TRAINING_DAYS,
  trainingPermissionSchema,
} from '@radarepp/schema';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { FilesService } from '../src/files/files.service.js';
import { trainingKey, TrainingService } from '../src/gate/training.service.js';
import { Browser, testEnv } from './browser.js';
import { newPlant } from './plant.js';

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

const drawing = () =>
  sharp({ create: { width: 900, height: 2000, channels: 3, background: '#9ab' } })
    .withExif({ IFD0: { Artist: 'hidden' } })
    .jpeg()
    .toBuffer();

/** A plant that keeps pictures, its station, and Ana, who accepted the terms. */
async function start() {
  const plant = await newPlant(app, owner);
  const at = async (token: string) => {
    const browser = new Browser(await app.getUrl(), '', plant.id);
    browser.headers = { [LINK_HEADER]: token };
    return browser;
  };
  const ana = await plant.person('Ana Mora', 'M');
  const link = await plant.browser.send(`/api/people/${ana}/induction-link`, {});
  const invited = await at(linkSchema.parse(await link.json()).token);
  const signed = await invited.send('/api/worker-access/pin', { pin: '2580' });
  const own = await at(phoneTokenSchema.parse(await signed.json()).token);
  const accept = () => own.send('/api/profile/terms', { version: TERMS_VERSION });
  const turn = async (training: boolean) => {
    const settings = { face: false, checks: { helmet: 'warn' }, training };
    const saved = await plant.browser.send('/api/station-settings', settings, 'PUT');
    expect(saved.status).toBe(204);
  };
  const pairing = await plant.browser.send('/api/gate-phones', { name: 'Estación' });
  const code = await at(pairingSchema.parse(await pairing.json()).token);
  const connection = await code.send('/api/gate-connect', {});
  const station = await at(connectionSchema.parse(await connection.json()).token);
  const keep = async (id: string = randomUUID(), person = ana, query = 'why=doubt&saw=helmet') =>
    (
      await station.send(
        `/api/gate-access/people/${person}/training?id=${id}&${query}`,
        await drawing(),
      )
    ).status;
  const total = async () =>
    stationStateSchema.parse(await (await plant.browser.send('/api/station-settings')).json())
      .pictures;
  const listed = async () =>
    gateListSchema
      .parse(await (await station.send('/api/gate-access/list')).json())
      .people.find(({ id }) => id === ana)?.training;
  const permission = async () =>
    trainingPermissionSchema.parse(
      await (await plant.browser.send(`/api/training-permissions/${ana}`)).json(),
    );
  const allow = async (allowed: boolean, person = ana) =>
    (await plant.browser.send(`/api/training-permissions/${person}`, { allowed }, 'PUT')).status;
  const file = (id: string) => app.get(FilesService).read(trainingKey(plant.id, id));
  return { ...plant, ana, accept, turn, keep, total, listed, permission, allow, file };
}

test('keeps a picture only if the plant turned it on and the person accepted the terms', async () => {
  const { accept, turn, keep, total, listed } = await start();
  expect(await keep()).toBe(404);
  await turn(true);
  expect(await listed()).toBe(false);
  expect(await keep()).toBe(404);
  await accept();
  expect(await listed()).toBe(true);
  expect(await keep()).toBe(204);
  expect(await total()).toBe(1);

  await turn(false);
  expect(await listed()).toBe(false);
  expect(await keep()).toBe(404);

  const other = await start();
  await other.turn(true);
  await other.accept();
  expect(await other.keep(randomUUID(), randomUUID())).toBe(404);
  expect(await other.total()).toBe(0);
});

test('an old version of the terms is not enough', async () => {
  const { ana, id, turn, keep } = await start();
  await turn(true);
  await owner.query(
    "insert into worker_terms (company_id, person_id, version) values ($1, $2, '3-provisional')",
    [id, ana],
  );
  expect(await keep()).toBe(404);
});

test('draws it again, and sending it twice keeps it once', async () => {
  const { accept, turn, keep, total, file } = await start();
  await turn(true);
  await accept();
  const id = randomUUID();
  expect(await keep(id)).toBe(204);
  expect(await keep(id)).toBe(204);
  expect(await total()).toBe(1);
  const { height, exif } = await sharp(await file(id)).metadata();
  expect(height).toBe(1600);
  expect(exif).toBeUndefined();

  const unknown = randomUUID();
  expect(await keep(unknown, undefined, 'why=because&saw=')).toBe(400);
  expect(await keep(unknown, undefined, 'why=doubt&saw=hat')).toBe(400);
  expect(await keep(unknown, undefined, 'why=wrong&saw=')).toBe(204);
});

test('taking the permission back erases the pictures and stops new ones', async () => {
  const { accept, turn, keep, permission, allow, listed, file } = await start();
  await turn(true);
  await accept();
  const id = randomUUID();
  await keep(id);
  expect(await permission()).toEqual({ accepted: true, withdrawn: false, pictures: 1 });
  expect(await allow(false)).toBe(204);
  expect(await permission()).toEqual({ accepted: true, withdrawn: true, pictures: 0 });
  await expect(file(id)).rejects.toThrow();
  expect(await listed()).toBe(false);
  expect(await keep()).toBe(404);

  expect(await allow(true)).toBe(204);
  expect(await keep()).toBe(204);

  const other = await start();
  expect(await other.allow(false, (await start()).ana)).toBe(404);
});

test('the old ones and those of who left are erased', async () => {
  const { id, ana, browser, accept, turn, keep, total, file, person } = await start();
  await turn(true);
  await accept();
  await person('Luis Rojas', 'M');
  const [old, recent] = [randomUUID(), randomUUID()];
  await keep(old);
  await keep(recent);
  await owner.query(
    `update training_pictures set created_at = now() - interval '${TRAINING_DAYS + 1} days' where id = $1`,
    [old],
  );
  await app.get(TrainingService).run();
  expect(await total()).toBe(1);
  await expect(file(old)).rejects.toThrow();
  expect((await file(recent)).length).toBeGreaterThan(0);

  expect((await browser.send(`/api/people/${ana}/leave`, {})).status).toBeLessThan(300);
  await app.get(TrainingService).clean(id);
  expect(await total()).toBe(0);
  await expect(file(recent)).rejects.toThrow();
});

test('a station cannot fill the store', async () => {
  const { id, ana, accept, turn, keep } = await start();
  await turn(true);
  await accept();
  await owner.query(
    `insert into training_pictures (id, company_id, person_id, why, saw)
     select gen_random_uuid(), $1, $2, 'doubt', '[]' from generate_series(1, 300)`,
    [id, ana],
  );
  expect(await keep()).toBe(429);
});
