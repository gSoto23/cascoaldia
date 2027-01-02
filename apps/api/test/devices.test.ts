import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  connectionSchema,
  type DeviceReport,
  devicesSchema,
  LINK_HEADER,
  pairingSchema,
} from '@radarepp/schema';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { createManager } from '../src/db/seed.js';
import { DevicesService } from '../src/gate/devices.service.js';
import { Browser, testEnv } from './browser.js';
import { readMail } from './mailbox.js';
import { newPlant } from './plant.js';

const at = '/api/administration/devices';
const password = randomBytes(12).toString('hex');
const email = `${randomUUID()}@radarepp.test`;
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;
let platform: Browser;

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
  await createManager(drizzle(owner), { name: 'Persona', email, password, administrator: true });
  platform = new Browser(await app.getUrl(), password);
  await platform.signIn(email);
  await platform.enroll();
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

const station: DeviceReport = {
  kind: 'station',
  version: 'abc123',
  camera: true,
  model: 'modelo-inventado',
  waiting: 0,
};

/** A plant with one station connected, whose name nobody else has. */
async function start() {
  const plant = await newPlant(app, owner);
  const name = `Estación ${randomUUID().slice(0, 8)}`;
  const { token: code } = pairingSchema.parse(
    await (await plant.browser.send('/api/gate-phones', { name })).json(),
  );
  const guest = new Browser(await app.getUrl(), '', plant.id);
  guest.headers = { [LINK_HEADER]: code };
  const { token } = connectionSchema.parse(
    await (await guest.send('/api/gate-connect', {})).json(),
  );
  const device = new Browser(await app.getUrl(), '', plant.id);
  device.headers = { [LINK_HEADER]: token };
  const report = async (change: Partial<DeviceReport> = {}) =>
    (await device.send('/api/gate-access/status', { ...station, ...change })).status;
  const shown = async () => {
    const { devices } = devicesSchema.parse(await (await platform.send(at)).json());
    return devices.find(({ companyId }) => companyId === plant.id);
  };
  const silent = (minutes: number) =>
    owner.query(
      "update gate_phones set last_seen_at = now() - $2 * interval '1 minute' where company_id = $1",
      [plant.id, minutes],
    );
  /** Someone scanned there, so many days ago at this hour. */
  const scanned = (days: number) =>
    owner.query(
      `insert into gate_entries (id, company_id, phone_id, passed, reasons, scanned_at, list_made_at)
       select gen_random_uuid(), company_id, id, true, '[]', now() - $2 * interval '1 day', now()
       from gate_phones where company_id = $1`,
      [plant.id, days],
    );
  const connected = (days: number) =>
    owner.query(
      "update gate_phones set connected_at = now() - $2 * interval '1 day' where company_id = $1",
      [plant.id, days],
    );
  const notices = async () =>
    (await readMail(inject('mailUrl'), email)).filter((text) => text.includes(name));
  return { ...plant, name, device, report, shown, silent, scanned, connected, notices };
}

const review = () => app.get(DevicesService).review();

test('only who runs the platform sees and disconnects the devices of every account', async () => {
  const { id: company, browser, device, name, report, shown } = await start();
  expect(await report()).toBe(204);
  const found = await shown();
  expect(found).toMatchObject({ ...station, company: 'Planta Inventada', name, status: 'working' });
  const one = `${at}/${company}/${found?.id ?? ''}`;

  const stranger = new Browser(await app.getUrl(), password);
  const inside = new Browser(await app.getUrl(), password);
  const other = `${randomUUID()}@radarepp.test`;
  await createManager(drizzle(owner), {
    name: 'Persona',
    email: other,
    password,
    administrator: true,
  });
  await inside.signIn(other);
  for (const [path, method] of [
    [at, 'GET'],
    [one, 'DELETE'],
  ] as const) {
    expect((await stranger.send(path, undefined, method)).status).toBe(401);
    expect((await browser.send(path, undefined, method)).status).toBe(403);
    // Who runs the platform, before the second step.
    expect((await inside.send(path, undefined, method)).status).toBe(403);
  }

  // With the account of someone else, it does not exist.
  const wrong = `${at}/${randomUUID()}/${found?.id ?? ''}`;
  expect((await platform.send(wrong, undefined, 'DELETE')).status).toBe(404);
  expect((await platform.send(one, undefined, 'DELETE')).status).toBe(204);
  expect(await shown()).toBeUndefined();
  expect(await report()).toBe(401);
  expect((await device.send('/api/gate-access/list')).status).toBe(401);
});

test('a device says only what was agreed, and only about itself', async () => {
  const { report, shown, device } = await start();
  // Connected, but it has not said anything yet.
  expect(await shown()).toMatchObject({ kind: null, version: null, status: 'working' });
  expect(await report({ waiting: -1 })).toBe(400);
  expect(await report({ version: 'x'.repeat(41) })).toBe(400);
  expect((await device.send('/api/gate-access/status', { kind: 'other' })).status).toBe(400);
  const guest = new Browser(await app.getUrl(), '');
  expect((await guest.send('/api/gate-access/status', station)).status).toBe(401);

  expect(await report({ camera: false })).toBe(204);
  expect((await shown())?.status).toBe('failing');
  expect(await report({ model: null })).toBe(204);
  expect((await shown())?.status).toBe('failing');
  // The camera of a phone opens only while someone uses it.
  expect(await report({ kind: 'phone', camera: null, model: null, waiting: 3 })).toBe(204);
  expect(await shown()).toMatchObject({ kind: 'phone', status: 'working', waiting: 3 });
});

test('tells once that a station stopped, and again if it comes back and stops', async () => {
  const { report, shown, silent, scanned, notices, name } = await start();
  await report();
  await scanned(1);
  await silent(10);
  await review();
  expect((await shown())?.status).toBe('working');
  expect(await notices()).toHaveLength(0);

  await silent(20);
  expect((await shown())?.status).toBe('stopped');
  // Two at the same time send only one.
  await Promise.all([review(), review()]);
  await review();
  const [notice, ...more] = await notices();
  expect(notice).toContain(`Planta Inventada, ${name}`);
  expect(notice).toContain('/estaciones');
  expect(more).toEqual([]);

  // It came back after the notice, and stopped again.
  await owner.query(
    "update gate_phones set stopped_notice_at = now() - interval '2 hours' where name = $1",
    [name],
  );
  await review();
  expect(await notices()).toHaveLength(2);
});

test('says nothing at an hour when the station is not used, or about a phone', async () => {
  const { report, shown, silent, scanned, connected, notices } = await start();
  await report();
  await silent(60);
  expect((await shown())?.status).toBe('quiet');
  // New, any day counts. Later, only the same day of the week.
  await scanned(2);
  expect((await shown())?.status).toBe('stopped');
  await connected(30);
  expect((await shown())?.status).toBe('quiet');
  await scanned(7);
  expect((await shown())?.status).toBe('stopped');
  await report({ kind: 'phone' });
  await silent(60);
  expect((await shown())?.status).toBe('quiet');
  await review();
  expect(await notices()).toHaveLength(0);
});

test('an account that is turned off does not show its devices', async () => {
  const { id, report, shown } = await start();
  await report();
  await owner.query('update companies set active = false where id = $1', [id]);
  expect(await shown()).toBeUndefined();
});
