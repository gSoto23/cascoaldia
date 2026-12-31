import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  linkSchema,
  ordersSchema,
  LINK_HEADER,
  peopleSchema,
  personDetailSchema,
  phoneTokenSchema,
  profileSchema,
  FACE_VERSION,
  TERMS_VERSION,
} from '@radarepp/schema';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { networkOf } from '../src/profile/network-limit.js';
import { Browser, testEnv } from './browser.js';
import { newPlant } from './plant.js';

const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

const PIN = '2580';

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

const phoneAt = async (slug: string, token = '') => {
  const browser = new Browser(await app.getUrl(), '', slug);
  browser.headers = { [LINK_HEADER]: token };
  return browser;
};
const portrait = (background = '#c98') =>
  sharp({ create: { width: 800, height: 1000, channels: 3, background } })
    .jpeg()
    .toBuffer();

/** A plant with Ana, who has cédula 1-9999-0001. */
async function start() {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  const path = `/api/people/${ana}`;
  const phone = (token?: string) => phoneAt(plant.id, token);
  const link = async (path = `/api/people/${ana}/induction-link`) =>
    phone(linkSchema.parse(await (await plant.browser.send(path, {})).json()).token);
  /** Ana with her profile open. */
  const enter = async ({ terms = true } = {}) => {
    const response = await (await link()).send('/api/worker-access/pin', { pin: PIN });
    const own = await phone(phoneTokenSchema.parse(await response.json()).token);
    if (terms) await own.send('/api/profile/terms', { version: TERMS_VERSION });
    return own;
  };
  const signIn = async (change: object = {}, from?: Browser) =>
    (from ?? (await phone())).send('/api/profile/sign-in', {
      idNumber: '1-9999-0001',
      pin: PIN,
      ...change,
    });
  const detail = async () =>
    personDetailSchema.parse(await (await plant.browser.send(path)).json());
  return { ...plant, ana, path, phone, link, enter, signIn, detail };
}

const status = async (browser: Browser, path = '/api/profile') => (await browser.send(path)).status;
const read = async (browser: Browser) =>
  profileSchema.parse(await (await browser.send('/api/profile')).json());

test('the link makes a PIN once, and then the cédula and the PIN open the profile', async () => {
  const { phone, link, signIn, detail } = await start();
  expect((await detail()).hasPin).toBe(false);
  expect((await signIn()).status).toBe(401);

  const invited = await link();
  expect(await (await invited.send('/api/worker-access')).json()).toEqual({
    plant: 'Planta Inventada',
    name: 'Ana Mora',
  });
  const create = async (pin: string) =>
    (await invited.send('/api/worker-access/pin', { pin })).status;
  for (const easy of ['0000', '1234', '9876', '9999', '0001']) {
    expect([easy, await create(easy)]).toEqual([easy, 409]);
  }
  for (const wrong of ['', '123', '12345', 'abcd']) expect(await create(wrong)).toBe(400);
  expect(await create(PIN)).toBe(200);
  expect(await create('1470')).toBe(401);

  const response = await signIn();
  expect(response.status).toBe(200);
  const { token } = phoneTokenSchema.parse(await response.json());
  expect((await read(await phone(token))).name).toBe('Ana Mora');
  expect(await detail()).toMatchObject({ hasPin: true, inductionLinkExpiresOn: null });
});

test('five wrong PINs block it, also for the right one, until there is a new link', async () => {
  const { enter, signIn } = await start();
  const remembered = await enter();
  // A good one starts the count again.
  for (let i = 0; i < 4; i++) expect((await signIn({ pin: '1111' })).status).toBe(401);
  expect((await signIn()).status).toBe(200);
  const tries = await Promise.all(Array.from({ length: 8 }, () => signIn({ pin: '1111' })));
  expect(new Set(tries.map((one) => one.status))).toEqual(new Set([401]));
  expect((await signIn()).status).toBe(401);
  // Whoever tries PINs does not throw out the person.
  expect(await status(remembered)).toBe(200);

  await enter();
  expect((await signIn()).status).toBe(200);
  expect(await status(remembered)).toBe(401);
});

test('one network address cannot try a PIN on everybody', async () => {
  const { phone, signIn } = await start();
  const stranger = await phone();
  const attempt = async (i: number) =>
    (await signIn({ idNumber: String(199_995_000 + i) }, stranger)).status;
  for (let i = 0; i < 20; i++) expect(await attempt(i)).toBe(401);
  expect(await attempt(20)).toBe(429);
  // The rest of the plant goes on.
  expect((await signIn()).status).toBe(401);
});

test('changing the end of an IPv6 address does not give more tries', () => {
  const home = networkOf('2001:db8:1:2::1');
  expect(networkOf('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe(home);
  expect(networkOf('2001:db8:1:3::1')).not.toBe(home);
  expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0');
  expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
  expect(networkOf('::ffff:203.0.113.7')).not.toBe(networkOf('::ffff:203.0.113.8'));
});

test('nothing opens before accepting the terms, and what was accepted stays written', async () => {
  const { id, ana, enter } = await start();
  const own = await enter({ terms: false });
  expect(await read(own)).toEqual({ plant: 'Planta Inventada', name: 'Ana Mora', own: null });
  expect(await status(own, '/api/profile/photo')).toBe(403);
  expect((await own.send('/api/profile/photo', await portrait(), 'PUT')).status).toBe(403);
  const rosa = { name: 'Rosa Mora', phone: '0000-0001' };
  const contact = async () => (await own.send('/api/profile/emergency', rosa, 'PUT')).status;
  expect(await contact()).toBe(403);
  const exam = { id: randomUUID(), versionId: randomUUID(), answers: [0] };
  expect((await own.send('/api/profile/exams', exam)).status).toBe(403);
  expect((await own.send('/api/profile/terms', { version: 'otra' })).status).toBe(400);

  const accept = () => own.send('/api/profile/terms', { version: TERMS_VERSION });
  expect([(await accept()).status, (await accept()).status]).toEqual([204, 204]);
  expect((await read(own)).own).toMatchObject({ position: 'Bodega', emergency: null });
  expect(await contact()).toBe(204);
  expect((await read(own)).own?.emergency).toEqual({ name: 'Rosa Mora', phone: '00000001' });
  const { rows } = await owner.query(
    'select person_id, version from worker_terms where company_id = $1',
    [id],
  );
  expect(rows).toEqual([{ person_id: ana, version: TERMS_VERSION }]);
});

test('the person writes their own sizes, only of what their position needs', async () => {
  const { enter, detail, browser, ana } = await start();
  await owner.query(`update people set sizes = '{"shoes":"40"}' where id = $1`, [ana]);
  const early = await enter({ terms: false });
  expect((await early.send('/api/profile/sizes', { gloves: 'L' }, 'PUT')).status).toBe(403);
  const own = await enter();
  const save = async (sizes: object) => (await own.send('/api/profile/sizes', sizes, 'PUT')).status;
  expect(await save({ gloves: ' l ' })).toBe(204);
  expect((await read(own)).own?.sizes).toEqual({ gloves: 'L', shoes: '40' });
  expect((await detail()).person.sizes).toEqual({ gloves: 'L', shoes: '40' });
  // Its position asks for a helmet and gloves.
  for (const wrong of [{ respirator: 'M' }, { gloves: '' }, { gloves: 'x'.repeat(11) }]) {
    expect([wrong, await save(wrong)]).toEqual([wrong, 400]);
  }
  expect((await browser.send('/api/profile/sizes', { gloves: 'S' }, 'PUT')).status).toBe(401);
});

test('shows the same badge the gate reads, and nothing about anyone else', async () => {
  const { enter, detail, person } = await start();
  await person('Beto Dos', 'M');
  const own = await enter();
  expect((await read(own)).own).toMatchObject({
    badgeCode: (await detail()).person.badgeCode,
    kind: 'plant',
    photo: 'none',
    course: null,
  });
  const text = await (await own.send('/api/profile')).text();
  for (const secret of ['Beto', '199990001', 'pinHash']) expect(text).not.toContain(secret);
  for (const path of ['/api/people', '/api/worker-access', '/api/gate-access/list', '/api/me']) {
    expect([path, await status(own, path)]).toEqual([path, 401]);
  }
});

test('a photo waits for the manager, and the gate only knows the approved one', async () => {
  const { browser, path, enter, detail } = await start();
  const own = await enter();
  const send = async (color: string) =>
    (await own.send('/api/profile/photo', await portrait(color), 'PUT')).status;
  const photo = async () => (await read(own)).own?.photo;
  const review = async (photoId: string | null, good: boolean) =>
    (
      await browser.send(
        `${path}/photos/${photoId ?? ''}${good ? '/approval' : ''}`,
        good ? {} : undefined,
        good ? 'POST' : 'DELETE',
      )
    ).status;

  expect(await send('#c98')).toBe(204);
  const first = (await detail()).person;
  expect(first.photoId).toBeNull();
  expect(await photo()).toBe('waiting');
  expect(await status(own, '/api/profile/photo')).toBe(404);
  expect(await status(browser, `${path}/photos/${first.proposedPhotoId ?? ''}`)).toBe(200);

  // The person sent another while the manager was looking at the first.
  expect(await send('#abc')).toBe(204);
  expect(await review(first.proposedPhotoId, true)).toBe(404);
  const second = (await detail()).person.proposedPhotoId;
  expect(await review(second, true)).toBe(204);
  expect((await detail()).person).toMatchObject({ photoId: second, proposedPhotoId: null });
  expect(await photo()).toBe('approved');
  expect(await status(own, '/api/profile/photo')).toBe(200);

  // A refused one leaves the approved one in its place.
  expect(await send('#123')).toBe(204);
  expect(await review((await detail()).person.proposedPhotoId, false)).toBe(204);
  expect((await detail()).person).toMatchObject({ photoId: second, proposedPhotoId: null });
  expect(await photo()).toBe('refused');
  expect(await status(own, '/api/profile/photo')).toBe(200);
});

test('leaving the phone, the plant or the link closes the profile', async () => {
  const { id, browser, path, link, enter, signIn } = await start();
  const own = await enter();
  expect((await own.send('/api/profile', undefined, 'DELETE')).status).toBe(204);
  expect(await status(own)).toBe(401);

  const old = await link();
  const current = await link();
  expect(await status(old, '/api/worker-access')).toBe(401);
  await owner.query(
    `update induction_links set expires_at = now() - interval '1 minute' where company_id = $1`,
    [id],
  );
  expect(await status(current, '/api/worker-access')).toBe(401);
  const last = await link();
  await browser.send(`${path}/induction-link`, undefined, 'DELETE');
  expect(await status(last, '/api/worker-access')).toBe(401);

  const again = await enter();
  const waiting = await link();
  await browser.send(`${path}/leave`, {});
  expect(await status(again)).toBe(401);
  // Coming back to work does not bring back the PIN, the phone or the link.
  const { people } = peopleSchema.parse(await (await browser.send('/api/people')).json());
  expect(people).toEqual([]);
  await owner.query('update people set active = true where company_id = $1', [id]);
  expect(await status(again)).toBe(401);
  expect(await status(waiting, '/api/worker-access')).toBe(401);
  expect((await signIn()).status).toBe(401);
});

test('nothing crosses to another plant, and the database holds no secret', async () => {
  const [one, two] = [await start(), await start()];
  const own = await one.enter();
  // The same cédula exists there, with no PIN.
  expect((await one.signIn({}, await phoneAt(two.id))).status).toBe(401);
  const secret = own.headers[LINK_HEADER]?.split('.')[1] ?? '';
  expect(await status(await phoneAt(two.id, `${two.id}.${secret}`))).toBe(401);
  expect((await two.browser.send(`${one.path}/induction-link`, {})).status).toBe(404);

  await own.send('/api/profile/photo', await portrait(), 'PUT');
  const photo = `${one.path}/photos/${(await one.detail()).person.proposedPhotoId ?? ''}`;
  expect(await status(two.browser, photo)).toBe(404);
  expect((await two.browser.send(`${photo}/approval`, {})).status).toBe(404);
  expect((await two.browser.send(photo, undefined, 'DELETE')).status).toBe(404);

  const { rows } = await owner.query(
    'select pin_hash, token_hash from worker_pins join worker_phones using (person_id)',
  );
  expect(JSON.stringify(rows)).not.toContain(secret);
  expect(JSON.stringify(rows)).not.toContain(`"${PIN}"`);
});

test('asks to replace only what they have, once, and sees the answer', async () => {
  const plant = await start();
  const { ana, helmet, gloves, browser } = plant;
  const own = await plant.enter();
  const ask = async (equipmentId: string, reason = 'broken', from = own) =>
    (await from.send('/api/profile/replacements', { equipmentId, reason })).status;
  const states = async () =>
    (await read(own)).own?.equipment.map((one) => `${one.name}: ${one.replacement}`);
  const asked = async () =>
    ordersSchema.parse(await (await browser.send('/api/orders?days=30')).json()).replacements;

  // It was never handed out, so there is nothing to replace.
  expect(await ask(helmet)).toBe(400);
  await plant.deliver(ana, [helmet]);
  expect(await ask(gloves)).toBe(400);
  expect(await ask(randomUUID())).toBe(400);
  expect(await ask(helmet, 'otra')).toBe(400);
  expect(await ask(helmet, 'broken', await plant.phone())).toBe(401);
  expect(await states()).toEqual(['Casco: none', 'Guantes: none']);

  expect(await ask(helmet)).toBe(204);
  expect(await ask(helmet, 'lost')).toBe(204);
  expect(await states()).toEqual(['Casco: asked', 'Guantes: none']);
  const [first, ...others] = await asked();
  expect(others).toEqual([]);
  expect(first?.reason).toBe('broken');

  const refuse = `/api/orders/replacements/${first?.id ?? ''}/refuse`;
  const other = await start();
  expect((await other.browser.send(refuse, {})).status).toBe(404);
  expect((await browser.send(refuse, {})).status).toBe(204);
  expect(await states()).toEqual(['Casco: refused', 'Guantes: none']);
  expect(await asked()).toEqual([]);

  // They can ask again, and receiving it closes it.
  expect(await ask(helmet, 'worn')).toBe(204);
  expect(await asked()).toMatchObject([{ reason: 'worn', ordered: false }]);
  await plant.deliver(ana, [helmet]);
  expect(await states()).toEqual(['Casco: none', 'Guantes: none']);
});

test('nobody asks for a replacement before accepting the terms', async () => {
  const plant = await start();
  await plant.deliver(plant.ana, [plant.helmet]);
  const own = await plant.enter({ terms: false });
  const input = { equipmentId: plant.helmet, reason: 'broken' };
  expect((await own.send('/api/profile/replacements', input)).status).toBe(403);
});

test('the face is used only when the plant and the person say yes, and it can be taken back', async () => {
  const { id, browser, enter } = await start();
  const own = await enter();
  const answer = (allowed: boolean, version: string = FACE_VERSION) =>
    own.send('/api/profile/face', { allowed, version }, 'PUT');
  const face = async () => (await read(own)).own?.face;

  expect(await face()).toBeNull();
  expect((await answer(true)).status).toBe(403);

  const settings = { face: true, checks: { helmet: 'warn', vest: 'warn' }, training: false };
  await browser.send('/api/station-settings', settings, 'PUT');
  expect(await face()).toBe(false);
  expect((await answer(true, 'otra')).status).toBe(400);
  expect((await answer(true)).status).toBe(204);
  expect(await face()).toBe(true);
  expect((await answer(false)).status).toBe(204);
  expect(await face()).toBe(false);
  expect((await answer(true)).status).toBe(204);

  // Both times stay written, and the plant can still turn it off for everyone.
  const { rows } = await owner.query<{ withdrawn: boolean }>(
    `select withdrawn_at is not null as withdrawn from face_permissions
     where company_id = $1 order by accepted_at`,
    [id],
  );
  expect(rows).toEqual([{ withdrawn: true }, { withdrawn: false }]);
  await browser.send('/api/station-settings', { ...settings, face: false }, 'PUT');
  expect(await face()).toBeNull();
  expect((await answer(false)).status).toBe(204);
});
