import {
  createdSchema,
  entranceSchema,
  joinSchema,
  joinsSchema,
  LINK_HEADER,
  peopleSchema,
  phoneTokenSchema,
} from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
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

const phoneAt = async (slug: string) => new Browser(await app.getUrl(), '', slug);

async function start() {
  const plant = await newPlant(app, owner);
  /** A phone that scanned the poster and asked. */
  const ask = async (name: string, idNumber: string) => {
    const phone = await phoneAt(plant.id);
    const response = await phone.send('/api/profile/join', { name, idNumber });
    expect(response.status).toBe(200);
    phone.headers = { [LINK_HEADER]: phoneTokenSchema.parse(await response.json()).token };
    const see = async () => joinSchema.parse(await (await phone.send('/api/profile/join')).json());
    const choose = (pin: string) => phone.send('/api/profile/join/pin', { pin });
    return { phone, see, choose };
  };
  const joins = async () =>
    joinsSchema.parse(await (await plant.browser.send('/api/joins')).json()).joins;
  const approve = (id: string, positionId: string | null) =>
    plant.browser.send(`/api/joins/${id}/approval`, { positionId });
  const people = async () =>
    peopleSchema.parse(await (await plant.browser.send('/api/people')).json()).people;
  return { ...plant, ask, joins, approve, people };
}

const idOf = async (response: Response) => createdSchema.parse(await response.json()).id;

test('someone new asks, is approved with a position, and enters with the PIN they chose', async () => {
  const { id: slug, ask, joins, approve, people, position } = await start();
  const { see, choose } = await ask('Ana Mora', '1-9999-0050');
  const mine = await see();
  expect(mine).toEqual({
    plant: 'Planta Inventada',
    name: 'Ana Mora',
    code: expect.stringMatching(/^\d{4}$/) as string,
    state: 'waiting',
  });
  expect((await choose('2580')).status).toBe(401);

  const [join] = await joins();
  expect(join).toMatchObject({ idNumber: '199990050', code: mine.code, person: null });
  const id = join?.id ?? '';
  // Someone new needs a position, and one of this plant.
  expect((await approve(id, null)).status).toBe(400);
  expect((await approve(id, crypto.randomUUID())).status).toBe(404);
  expect(await people()).toEqual([]);
  const personId = await idOf(await approve(id, position));
  expect(await people()).toMatchObject([{ id: personId, name: 'Ana Mora', kind: 'plant' }]);
  expect((await approve(id, position)).status).toBe(404);
  expect(await joins()).toEqual([]);

  expect((await see()).state).toBe('approved');
  expect((await choose('1234')).status).toBe(409);
  const chosen = await choose('2580');
  expect(chosen.status).toBe(200);
  const own = await phoneAt(slug);
  own.headers = { [LINK_HEADER]: phoneTokenSchema.parse(await chosen.json()).token };
  expect((await own.send('/api/profile')).status).toBe(200);
  // It served once, and nothing of it is left.
  expect((await choose('2581')).status).toBe(401);
  const left = await owner.query('select 1 from join_requests where company_id = $1', [slug]);
  expect(left.rowCount).toBe(0);

  const other = await phoneAt(slug);
  const signIn = { idNumber: '199990050', pin: '2580' };
  expect((await other.send('/api/profile/sign-in', signIn)).status).toBe(200);
});

test('someone added while they waited keeps who they are, and only the approved phone goes on', async () => {
  const { person, ask, joins, approve, people } = await start();
  const ana = await person('Ana Mora', 'M');
  const [right, wrong] = [await ask('Ana M', '199990001'), await ask('Otra Persona', '199990001')];
  expect(Object.keys(await right.see())).toEqual(['plant', 'name', 'code', 'state']);
  const all = await joins();
  expect(all).toHaveLength(2);
  expect(all[0]?.person).toEqual({ id: ana, name: 'Ana Mora', position: 'Bodega' });

  expect(await idOf(await approve(all[0]?.id ?? '', null))).toBe(ana);
  expect((await wrong.choose('2580')).status).toBe(401);
  expect((await right.choose('2580')).status).toBe(200);
  expect(await people()).toMatchObject([{ id: ana, name: 'Ana Mora', sizes: { gloves: 'M' } }]);
});

test('someone on the list chooses the PIN with their cédula, and a new one replaces it', async () => {
  const { id: slug, browser, person, joins } = await start();
  const ana = await person('Ana Mora', 'M');
  const idNumber = '1-9999-0001';
  const phone = await phoneAt(slug);
  const next = async (written: string) =>
    entranceSchema.parse(
      await (await phone.send('/api/profile/entrance', { idNumber: written })).json(),
    ).next;
  const choose = (pin: string, written = idNumber) =>
    phone.send('/api/profile/entrance/pin', { idNumber: written, pin });
  const signIn = async (pin: string) =>
    (await phone.send('/api/profile/sign-in', { idNumber, pin })).status;

  expect(await next('199990099')).toBe('join');
  expect((await choose('2580', '199990099')).status).toBe(404);
  expect(await next(idNumber)).toBe('choose');
  expect((await choose('1234')).status).toBe(409);
  const first = await choose('2580');
  expect(first.status).toBe(200);
  const own = await phoneAt(slug);
  own.headers = { [LINK_HEADER]: phoneTokenSchema.parse(await first.json()).token };
  expect((await own.send('/api/profile')).status).toBe(200);
  expect(await next(idNumber)).toBe('pin');
  // Nobody had to approve it.
  expect(await joins()).toEqual([]);

  // Even after too many wrong ones.
  for (let i = 0; i < 5; i++) expect(await signIn('1111')).toBe(401);
  expect(await signIn('2580')).toBe(401);
  expect((await choose('1470')).status).toBe(200);
  expect(await signIn('2580')).toBe(401);
  expect(await signIn('1470')).toBe(200);
  expect((await own.send('/api/profile')).status).toBe(401);

  await browser.send(`/api/people/${ana}/leave`, {});
  expect(await next(idNumber)).toBe('join');
  expect((await choose('3691')).status).toBe(404);
});

test('refused, old, or gone from the plant: none of them opens a profile', async () => {
  const { id: slug, browser, ask, joins, approve, position } = await start();
  const refused = await ask('Luis Araya', '199990051');
  const [first] = await joins();
  const answer = await browser.send(`/api/joins/${first?.id ?? ''}`, undefined, 'DELETE');
  expect(answer.status).toBe(204);
  expect((await refused.see()).state).toBe('refused');
  expect((await refused.choose('2580')).status).toBe(401);

  const gone = await ask('Marta Solano', '199990052');
  const [second] = await joins();
  const marta = await idOf(await approve(second?.id ?? '', position));
  await browser.send(`/api/people/${marta}/leave`, {});
  expect((await gone.choose('2580')).status).toBe(401);

  const old = await ask('Rosa Vega', '199990053');
  await owner.query(
    `update join_requests set created_at = now() - interval '4 days' where company_id = $1`,
    [slug],
  );
  expect((await old.phone.send('/api/profile/join')).status).toBe(401);
  expect(await joins()).toEqual([]);
});

test('each company sees its own, and its phones do not work at another address', async () => {
  const [one, other] = [await start(), await start()];
  const { phone } = await one.ask('Ana Mora', '199990054');
  expect(await other.joins()).toEqual([]);
  const [join] = await one.joins();
  expect((await other.approve(join?.id ?? '', other.position)).status).toBe(404);
  phone.slug = other.id;
  expect((await phone.send('/api/profile/join')).status).toBe(401);

  const nowhere = await phoneAt('no-existe');
  const asked = { name: 'Ana Mora', idNumber: '199990054' };
  expect((await nowhere.send('/api/profile/join', asked)).status).toBe(404);
  for (const path of ['/api/joins', '/api/profile/join']) {
    expect((await (await phoneAt(one.id)).send(path)).status).toBe(401);
  }
});

test('one network cannot fill the list', async () => {
  const { id } = await start();
  const phone = await phoneAt(id);
  const asked = { name: 'Persona Inventada', idNumber: '199990055' };
  const answers: number[] = [];
  for (let i = 0; i < 101; i++) {
    answers.push((await phone.send('/api/profile/join', asked)).status);
  }
  expect(answers.slice(0, 100).every((status) => status === 200)).toBe(true);
  expect(answers[100]).toBe(429);

  // Nor go through a list of cédulas.
  for (const [path, body, status] of [
    ['/api/profile/entrance', { idNumber: '199990055' }, 200],
    ['/api/profile/entrance/pin', { idNumber: '199990055', pin: '2580' }, 404],
  ] as const) {
    for (let i = 0; i < 100; i++) expect((await phone.send(path, body)).status).toBe(status);
    expect((await phone.send(path, body)).status).toBe(429);
  }
});
