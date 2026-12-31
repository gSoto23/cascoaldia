import {
  catalogSchema,
  type DeliveryInput,
  type ImportRow,
  badgesSchema,
  peopleSchema,
  personDetailSchema,
} from '@radarepp/schema';
import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { createManager } from '../src/db/seed.js';
import { addDays, today } from '../src/today.js';
import { Browser, testEnv } from './browser.js';

const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

/** A new empty company, with its manager already inside. */
async function newCompany() {
  const id = randomUUID();
  const email = `${id}@planta-ejemplo.test`;
  await owner.query('insert into companies (id, slug, name) values ($1, $2, $3)', [
    id,
    id,
    'Planta Inventada',
  ]);
  await createManager(drizzle(owner), { name: 'Karla Méndez', email, password, companyId: id });
  const browser = new Browser(await app.getUrl(), password, id);
  await browser.signIn(email);
  return { id, browser };
}

/** A company with one position that needs a helmet and gloves, and one person in it. */
async function newPlant() {
  const { id, browser } = await newCompany();
  const create = async (path: string, body: unknown) => {
    const response = await browser.send(path, body);
    expect(response.status).toBe(201);
    return ((await response.json()) as { id: string }).id;
  };
  const item = { doTip: 'Sí', dontTip: 'No' };
  const helmet = await create('/api/equipment', {
    ...item,
    name: 'Casco',
    picture: 'helmet',
    lifeDays: 730,
    sized: false,
  });
  const gloves = await create('/api/equipment', {
    ...item,
    name: 'Guantes',
    picture: 'gloves',
    lifeDays: 60,
    sized: false,
  });
  const position = await create('/api/positions', {
    name: 'Bodega',
    equipmentIds: [helmet, gloves],
  });
  const input = {
    idNumber: '199990001',
    name: 'Luis Araya',
    positionId: position,
    sizes: { clothes: 'M' },
    emergency: null,
  };
  const person = await create('/api/people', input);
  const detail = async () =>
    personDetailSchema.parse(await (await browser.send(`/api/people/${person}`)).json());
  return { id, browser, helmet, gloves, position, input, person, detail };
}

type Plant = Awaited<ReturnType<typeof newPlant>>;

const stroke = (color = '#0d1b2a') =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="240"><path d="M80 150C200 20 260 220 380 90S560 160 620 60" fill="none" stroke="${color}" stroke-width="6"/></svg>`,
    ),
  )
    .png()
    .toBuffer();

const delivery = async (plant: Plant, change: Partial<DeliveryInput> = {}) => ({
  id: randomUUID(),
  personId: plant.person,
  equipmentIds: [plant.helmet, plant.gloves],
  signature: (await stroke()).toString('base64'),
  ...change,
});

const portrait = () =>
  sharp({ create: { width: 900, height: 1200, channels: 3, background: '#c98' } })
    .withExif({ IFD0: { Artist: 'Persona Inventada' }, IFD3: { GPSLatitude: '9/1 56/1 0/1' } })
    .jpeg()
    .toBuffer();

async function storedFiles(prefix: string): Promise<string[]> {
  const { FILES_BUCKET, FILES_REGION, FILES_ENDPOINT, FILES_KEY, FILES_SECRET } = inject('files');
  const s3 = new S3Client({
    region: FILES_REGION,
    endpoint: FILES_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: FILES_KEY, secretAccessKey: FILES_SECRET },
  });
  const { Contents = [] } = await s3.send(
    new ListObjectsV2Command({ Bucket: FILES_BUCKET, Prefix: prefix }),
  );
  s3.destroy();
  return Contents.map((file) => file.Key ?? '');
}

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

describe('importing a spreadsheet', () => {
  const rows = (count: number): ImportRow[] =>
    Array.from({ length: count }, (_, i) => ({
      idNumber: String(199_990_001 + i),
      name: `Persona Inventada ${i + 1}`,
      position: i % 2 ? 'Bodega' : 'Empaque',
      sizes: { clothes: 'M' },
      emergency: null,
    }));

  test('loads 400 people, and creates the positions that were missing', async () => {
    const { browser } = await newCompany();
    const response = await browser.send('/api/people/import', { rows: rows(400) });
    expect(await response.json()).toEqual({
      created: 400,
      updated: 0,
      newPositions: ['Empaque', 'Bodega'],
    });
    const { people } = badgesSchema.parse(await (await browser.send('/api/people/badges')).json());
    expect(people).toHaveLength(400);
    expect(new Set(people.map((person) => person.badgeCode)).size).toBe(400);
  });

  test('loading it again updates people and keeps their badge', async () => {
    const { browser } = await newCompany();
    await browser.send('/api/people/import', { rows: rows(2) });
    const before = peopleSchema.parse(await (await browser.send('/api/people')).json());

    const changed = rows(3).map((row) => ({
      ...row,
      position: 'BODEGA',
      sizes: { shoes: ' 40 ', clothes: 'l' },
    }));
    const response = await browser.send('/api/people/import', { rows: changed });
    expect(await response.json()).toEqual({ created: 1, updated: 2, newPositions: [] });

    const after = peopleSchema.parse(await (await browser.send('/api/people')).json());
    expect(after.people.map((person) => person.sizes)).toEqual(
      Array(3).fill({ clothes: 'L', shoes: '40' }),
    );
    // Without a column, what was there stays.
    await browser.send('/api/people/import', { rows: [{ ...changed[0], sizes: {} }] });
    const again = peopleSchema.parse(await (await browser.send('/api/people')).json());
    expect(again.people[0]?.sizes).toEqual({ clothes: 'L', shoes: '40' });
    expect(after.people.slice(0, 2).map((person) => person.badgeCode)).toEqual(
      before.people.map((person) => person.badgeCode),
    );
  });

  test('a bad row stops the whole file', async () => {
    const { browser } = await newCompany();
    const [first, second] = rows(2);
    for (const bad of [
      [first, { ...second, name: '' }],
      [first, first],
    ]) {
      expect((await browser.send('/api/people/import', { rows: bad })).status).toBe(400);
    }
    const { people } = peopleSchema.parse(await (await browser.send('/api/people')).json());
    expect(people).toEqual([]);
  });
});

describe('people', () => {
  test('a character the database cannot keep is refused before it gets there', async () => {
    const { browser, position } = await newPlant();
    const person = {
      idNumber: '199990700',
      name: 'Ana\0Mora',
      positionId: position,
      sizes: {},
      emergency: null,
    };
    expect((await browser.send('/api/people', person)).status).toBe(400);
  });

  test('two people cannot share a cédula', async () => {
    const { browser, input } = await newPlant();
    const response = await browser.send('/api/people', { ...input, name: 'Otra Persona' });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ code: 'ID_NUMBER_TAKEN' });
  });

  test('a cédula is kept without dashes, and a wrong one is refused', async () => {
    const { browser, person, input, detail } = await newPlant();
    const save = async (idNumber: string) =>
      (await browser.send(`/api/people/${person}`, { ...input, idNumber }, 'PUT')).status;
    expect(await save('1-9999-0033')).toBe(200);
    expect((await detail()).person.idNumber).toBe('199990033');
    expect(await save('199 990 033 012')).toBe(200);
    for (const wrong of ['', '101', '1999900', '1999900330123', 'A99990033']) {
      expect([wrong, await save(wrong)]).toEqual([wrong, 400]);
    }
  });

  test('the emergency contact is whole or empty, and a spreadsheet without it keeps it', async () => {
    const { browser, person, input, detail } = await newPlant();
    const save = async (emergency: object | null) =>
      (await browser.send(`/api/people/${person}`, { ...input, emergency }, 'PUT')).status;
    for (const wrong of [
      { name: 'Rosa Mora', phone: '' },
      { name: '', phone: '00000001' },
    ]) {
      expect(await save(wrong)).toBe(400);
    }
    expect(await save({ name: 'Rosa Mora', phone: '+506 0000-0001' })).toBe(200);
    const rosa = { name: 'Rosa Mora', phone: '+50600000001' };
    expect((await detail()).person.emergency).toEqual(rosa);

    const { idNumber, name, sizes } = input;
    const load = async (emergency: object | null) => {
      const row = { idNumber, name, sizes, position: 'Bodega', emergency };
      await browser.send('/api/people/import', { rows: [row] });
      return (await detail()).person.emergency;
    };
    expect(await load(null)).toEqual(rosa);
    const other = { name: 'Otra Persona', phone: '00000002' };
    expect(await load(other)).toEqual(other);
  });

  test('someone who left and comes back is the same person, with another badge', async () => {
    const { browser, person, input, detail } = await newPlant();
    const emergency = { name: 'Rosa Mora', phone: '00000001' };
    await browser.send(`/api/people/${person}`, { ...input, emergency }, 'PUT');
    const before = (await detail()).person.badgeCode;
    await browser.send(`/api/people/${person}/leave`, {});
    const response = await browser.send('/api/people', { ...input, sizes: { gloves: 'L' } });
    expect(await response.json()).toEqual({ id: person });
    const after = (await detail()).person;
    expect(after.sizes).toEqual({ gloves: 'L' });
    expect(after.emergency).toBeNull();
    expect(after.badgeCode).not.toBe(before);
  });

  test('a new badge replaces the old one', async () => {
    const { browser, person, detail } = await newPlant();
    const before = (await detail()).person.badgeCode;
    expect((await browser.send(`/api/people/${person}/badge`, {})).status).toBe(204);
    expect((await detail()).person.badgeCode).not.toBe(before);
  });

  test('a photo is drawn again without hidden data, and a new one replaces it', async () => {
    const { id, browser, person, detail } = await newPlant();
    const original = await portrait();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const path = `/api/people/${person}/photo`;
    const missing = await browser.send(path);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBeNull();
    expect((await browser.send(path, original, 'PUT')).status).toBe(204);

    // The browser keeps it, and only for this session.
    const { headers } = await browser.send(`${path}/small`);
    expect(headers.get('cache-control')).toBe('private, max-age=604800');
    expect(headers.get('vary')).toContain('Cookie');

    const full = await sharp(await (await browser.send(path)).arrayBuffer()).metadata();
    expect(full).toMatchObject({ format: 'jpeg', width: 800, height: 1000 });
    expect(full.exif).toBeUndefined();
    const small = await sharp(await (await browser.send(`${path}/small`)).arrayBuffer()).metadata();
    expect(small).toMatchObject({ format: 'webp', width: 192, height: 192 });

    const first = (await detail()).person.photoId;
    await browser.send(path, await portrait(), 'PUT');
    expect((await detail()).person.photoId).not.toBe(first);
    expect(await storedFiles(`${id}/photos/`)).toHaveLength(2);
  });

  test('something that is not a JPEG is refused', async () => {
    const { browser, person } = await newPlant();
    const path = `/api/people/${person}/photo`;
    for (const file of [
      Buffer.from('<svg/>'),
      await stroke(),
      (await portrait()).subarray(0, 900),
    ]) {
      expect((await browser.send(path, file, 'PUT')).status).toBe(409);
    }
  });

  test('someone who leaves loses the photo, and the signed deliveries stay', async () => {
    const plant = await newPlant();
    const { id, browser, person } = plant;
    await browser.send(`/api/people/${person}/photo`, await portrait(), 'PUT');
    await browser.send('/api/deliveries', await delivery(plant));
    expect((await browser.send(`/api/people/${person}/leave`, {})).status).toBe(204);

    const list = peopleSchema.parse(await (await browser.send('/api/people')).json());
    expect(list.people).toEqual([]);
    expect(await storedFiles(`${id}/photos/`)).toEqual([]);
    expect(await storedFiles(`${id}/signatures/`)).toHaveLength(1);
  });
});

describe('deliveries', () => {
  test('a signed delivery sets the expiration of each thing', async () => {
    const plant = await newPlant();
    const { browser, detail, helmet, gloves } = plant;
    const equipment = async () => new Map((await detail()).person.equipment.map((e) => [e.id, e]));
    expect((await equipment()).get(helmet)?.expiresOn).toBeNull();

    const input = await delivery(plant);
    expect((await browser.send('/api/deliveries', input)).status).toBe(204);
    expect((await equipment()).get(helmet)?.expiresOn).toBe(addDays(today(), 730));
    expect((await equipment()).get(gloves)?.expiresOn).toBe(addDays(today(), 60));

    const [saved] = (await detail()).deliveries;
    expect(saved).toMatchObject({ deliveredOn: today(), deliveredBy: 'Karla Méndez' });
    const image = await browser.send(`/api/deliveries/${input.id}/signature`);
    const metadata = await sharp(await image.arrayBuffer()).metadata();
    expect(metadata).toMatchObject({ format: 'png', width: 600, height: 200 });
  });

  test('sending it twice saves it once', async () => {
    const plant = await newPlant();
    const input = await delivery(plant);
    const answers = await Promise.all([
      plant.browser.send('/api/deliveries', input),
      plant.browser.send('/api/deliveries', input),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([204, 204]);
    expect((await plant.detail()).deliveries).toHaveLength(1);
  });

  test("only the plant's people who still work here sign", async () => {
    const plant = await newPlant();
    const input = await delivery(plant);
    await plant.browser.send(`/api/people/${input.personId}/leave`, {});
    expect((await plant.browser.send('/api/deliveries', input)).status).toBe(404);
  });

  test('without a real signature nothing is saved', async () => {
    const plant = await newPlant();
    const blank = (await stroke('none')).toString('base64');
    const response = await plant.browser.send(
      '/api/deliveries',
      await delivery(plant, { signature: blank }),
    );
    expect(await response.json()).toEqual({ code: 'SIGNATURE_EMPTY' });
    expect((await plant.detail()).deliveries).toEqual([]);
  });

  test('a corrected delivery stays, and stops counting', async () => {
    const plant = await newPlant();
    const input = await delivery(plant);
    await plant.browser.send('/api/deliveries', input);
    const path = `/api/deliveries/${input.id}/correction`;
    expect((await plant.browser.send(path, { reason: 'Era para otra persona' })).status).toBe(204);

    const { person, deliveries } = await plant.detail();
    expect(person.equipment.map((item) => item.expiresOn)).toEqual([null, null]);
    expect(deliveries[0]?.correction).toEqual({
      reason: 'Era para otra persona',
      correctedBy: 'Karla Méndez',
    });
  });
});

test('one company cannot reach another one through any route', async () => {
  const theirs = await newPlant();
  const theirDelivery = await delivery(theirs);
  await theirs.browser.send(`/api/people/${theirs.person}/photo`, await portrait(), 'PUT');
  await theirs.browser.send('/api/deliveries', theirDelivery);
  const ours = await newPlant();

  const attempts: [string, unknown?, string?][] = [
    [`/api/people/${theirs.person}`],
    [`/api/people/${theirs.person}`, { ...ours.input, idNumber: '199990009' }, 'PUT'],
    [`/api/people/${theirs.person}/photo`],
    [`/api/people/${theirs.person}/photo/small`],
    [`/api/people/${theirs.person}/photo`, await portrait(), 'PUT'],
    [`/api/people/${theirs.person}/badge`, {}],
    [`/api/people/${theirs.person}/leave`, {}],
    ['/api/deliveries', await delivery(ours, { personId: theirs.person })],
    [`/api/deliveries/${theirDelivery.id}/signature`],
    [`/api/deliveries/${theirDelivery.id}/correction`, { reason: 'No es mía' }],
    [`/api/positions/${theirs.position}`, { name: 'Tomada', equipmentIds: [] }, 'PUT'],
    [
      `/api/equipment/${theirs.helmet}`,
      { name: 'Tomado', picture: 'other', lifeDays: 1, sized: false, doTip: '', dontTip: '' },
      'PUT',
    ],
  ];
  for (const attempt of attempts) {
    expect([attempt[0], (await ours.browser.send(...attempt)).status]).toEqual([attempt[0], 404]);
  }

  // Mixing something of theirs into something of ours.
  const mixed: [string, unknown][] = [
    ['/api/people', { ...ours.input, idNumber: '199990009', positionId: theirs.position }],
    ['/api/positions', { name: 'Mezcla', equipmentIds: [theirs.helmet] }],
    ['/api/deliveries', await delivery(ours, { equipmentIds: [theirs.helmet] })],
    ['/api/deliveries', await delivery(ours, { id: theirDelivery.id })],
  ];
  for (const [path, body] of mixed) {
    expect([path, (await ours.browser.send(path, body)).status]).toEqual([path, 400]);
  }

  const catalog = catalogSchema.parse(await (await ours.browser.send('/api/catalog')).json());
  expect(catalog.equipment.map((item) => item.id).sort()).toEqual(
    [ours.helmet, ours.gloves].sort(),
  );
  expect((await theirs.detail()).person.name).toBe('Luis Araya');
  expect((await theirs.detail()).deliveries).toHaveLength(1);
});

test('nothing of this opens without a session', async () => {
  const stranger = new Browser(await app.getUrl(), password);
  for (const path of ['/api/people', '/api/catalog', `/api/people/${randomUUID()}/photo`]) {
    expect((await stranger.send(path)).status).toBe(401);
  }
});
