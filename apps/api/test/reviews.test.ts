import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  connectionSchema,
  type EntryReason,
  LINK_HEADER,
  pairingSchema,
  pendingReviewSchema,
  REVIEW_DAYS,
  reviewsSchema,
} from '@radarepp/schema';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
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

const UNSEEN: EntryReason[] = [{ code: 'equipment_not_seen', name: 'Casco' }];

/** A plant with a station, a phone, and Ana. */
async function start() {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  const connect = async (name: string) => {
    const at = async (token: string) => {
      const browser = new Browser(await app.getUrl(), '', plant.id);
      browser.headers = { [LINK_HEADER]: token };
      return browser;
    };
    const pairing = await plant.browser.send('/api/gate-phones', { name });
    const code = await at(pairingSchema.parse(await pairing.json()).token);
    const answer = await code.send('/api/gate-connect', {});
    return at(connectionSchema.parse(await answer.json()).token);
  };
  const station = await connect('Estación');
  const phone = await connect('Portería');
  const scan = async (
    from: Browser,
    passed: boolean,
    reasons: EntryReason[] = [],
    ago = 0,
    personId = ana,
  ) => {
    const id = randomUUID();
    const scannedAt = new Date(Date.now() - ago).toISOString();
    const entry = { id, personId, passed, reasons, scannedAt, listMadeAt: scannedAt };
    const saved = await from.send('/api/gate-access/entries', { entries: [entry] });
    expect(saved.status).toBe(204);
    return id;
  };
  const list = async () =>
    reviewsSchema.parse(await (await plant.browser.send('/api/station-reviews')).json());
  const waiting = async () => (await list()).waiting.map(({ id }) => id);
  const finish = async (id: string, wore = true, from = plant.browser) =>
    (await from.send(`/api/station-reviews/${id}`, { wore })).status;
  const pending = async () =>
    pendingReviewSchema.parse(
      await (await phone.send(`/api/gate-access/people/${ana}/review`)).json(),
    ).review;
  return { ...plant, ana, station, phone, scan, list, waiting, finish, pending };
}

test('who a station stopped waits until one of the team checks it', async () => {
  const { station, scan, list, waiting, finish } = await start();
  await scan(station, true, UNSEEN, 9000);
  expect(await waiting()).toEqual([]);
  await scan(station, false, UNSEEN, 6000);
  // Only the last try of each person.
  const last = await scan(station, false, UNSEEN, 3000);
  expect(await waiting()).toEqual([last]);

  expect(await finish(last, true)).toBe(204);
  // Somebody else had it open too: the first one stays.
  expect(await finish(last, false)).toBe(204);
  const { waiting: left, done } = await list();
  expect(left).toEqual([]);
  expect(done).toMatchObject([{ id: last, wore: true, person: { name: 'Ana Mora' } }]);
  expect(done[0]?.by).not.toBe('');
});

test('the induction, an old stop and someone who passed later wait for nobody', async () => {
  const { station, phone, scan, waiting, finish } = await start();
  const taught = await scan(station, false, [{ code: 'induction_missing' }], 9000);
  expect(await waiting()).toEqual([]);
  expect(await finish(taught)).toBe(404);

  await scan(station, false, UNSEEN, (REVIEW_DAYS + 1) * 86_400_000);
  expect(await waiting()).toEqual([]);

  const stopped = await scan(station, false, UNSEEN, 6000);
  expect(await waiting()).toEqual([stopped]);
  await scan(phone, true);
  expect(await waiting()).toEqual([]);
});

test('the phone knows it, says who was right, and corrects the picture', async () => {
  const { id, ana, station, phone, scan, pending, list } = await start();
  expect(await pending()).toBeNull();
  const stopped = await scan(station, false, UNSEEN, 3000);
  await owner.query(
    `insert into training_pictures (id, company_id, person_id, why, saw)
     values ($1, $2, $3, 'doubt', '[]')`,
    [stopped, id, ana],
  );
  expect(await pending()).toEqual({ id: stopped, reasons: UNSEEN });
  const sent = await phone.send(`/api/gate-access/reviews/${stopped}`, { wore: true });
  expect(sent.status).toBe(204);
  expect(await pending()).toBeNull();
  expect((await list()).done).toMatchObject([{ by: 'Portería', wore: true }]);
  const { rows } = await owner.query('select why from training_pictures where id = $1', [stopped]);
  expect(rows).toEqual([{ why: 'missed' }]);
});

test('another plant neither sees it nor closes it', async () => {
  const { station, phone, scan, waiting } = await start();
  const stopped = await scan(station, false, UNSEEN);
  const other = await start();
  expect(await other.waiting()).toEqual([]);
  expect(await other.finish(stopped)).toBe(404);
  const theirs = await other.phone.send(`/api/gate-access/reviews/${stopped}`, { wore: true });
  expect(theirs.status).toBe(404);
  expect(await waiting()).toEqual([stopped]);
  // The phone of a guard does not open the list of the manager.
  expect((await phone.send('/api/station-reviews')).status).toBe(401);
});
