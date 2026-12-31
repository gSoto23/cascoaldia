import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  FACE_VERSION,
  faceAnswerSchema,
  gateListSchema,
  LINK_HEADER,
  linkSchema,
  pairingSchema,
  phoneTokenSchema,
  connectionSchema,
  stationStateSchema,
  TERMS_VERSION,
} from '@radarepp/schema';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { Browser, testEnv } from './browser.js';
import { newPlant } from './plant.js';

const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

/** Answers for Amazon, which never takes part in a test. */
let answer: { status: number; body: unknown };
let asked: { SourceImage: { Bytes: string }; SimilarityThreshold: number }[] = [];
const amazon = createServer((request, response) => {
  const parts: Buffer[] = [];
  request.on('data', (part: Buffer) => parts.push(part));
  request.on('end', () => {
    expect(request.headers['x-amz-target']).toBe('RekognitionService.CompareFaces');
    asked.push(JSON.parse(Buffer.concat(parts).toString()) as (typeof asked)[number]);
    response
      .writeHead(answer.status, { 'content-type': 'application/x-amz-json-1.1' })
      .end(JSON.stringify(answer.body));
  });
});

const face = (Height: number) => ({ BoundingBox: { Left: 0, Top: 0, Width: 0.1, Height } });
const faces = (matched: number[], others: number[] = []) => ({
  status: 200,
  body: {
    FaceMatches: matched.map((height) => ({ Similarity: 99, Face: face(height) })),
    UnmatchedFaces: others.map(face),
  },
});

beforeAll(async () => {
  await owner.connect();
  await new Promise<void>((resolve) => amazon.listen(0, '127.0.0.1', resolve));
  app = await createApp({
    ...testEnv(),
    FACES_KEY: 'invented',
    FACES_SECRET: 'not-a-secret',
    FACES_ENDPOINT: `http://127.0.0.1:${(amazon.address() as AddressInfo).port}`,
  });
  await app.listen(0, '127.0.0.1');
});

beforeEach(() => {
  asked = [];
  answer = faces([0.3]);
});

afterAll(async () => {
  await app.close();
  amazon.close();
  await owner.end();
});

const portrait = () =>
  sharp({ create: { width: 800, height: 1000, channels: 3, background: '#c98' } })
    .jpeg()
    .toBuffer();
const settings = { face: true, checks: { helmet: 'warn', vest: 'warn' }, training: false };

/** A plant with a station, and Ana, who has a photo and accepted. */
async function start() {
  const plant = await newPlant(app, owner);
  const at = async (token: string) => {
    const browser = new Browser(await app.getUrl(), '', plant.id);
    browser.headers = { [LINK_HEADER]: token };
    return browser;
  };
  const ana = await plant.person('Ana Mora', 'M');
  const put = await plant.browser.send(`/api/people/${ana}/photo`, await portrait(), 'PUT');
  expect(put.status).toBeLessThan(300);

  const link = await plant.browser.send(`/api/people/${ana}/induction-link`, {});
  const invited = await at(linkSchema.parse(await link.json()).token);
  const signed = await invited.send('/api/worker-access/pin', { pin: '2580' });
  const own = await at(phoneTokenSchema.parse(await signed.json()).token);
  await own.send('/api/profile/terms', { version: TERMS_VERSION });
  const accept = async (allowed: boolean) => {
    const response = await own.send('/api/profile/face', { allowed, version: FACE_VERSION }, 'PUT');
    expect(response.status).toBe(204);
  };
  const choose = (input: object) => plant.browser.send('/api/station-settings', input, 'PUT');
  await choose(settings);
  await accept(true);

  const pairing = await plant.browser.send('/api/gate-phones', { name: 'Estación' });
  const code = await at(pairingSchema.parse(await pairing.json()).token);
  const connection = await code.send('/api/gate-connect', {});
  const station = await at(connectionSchema.parse(await connection.json()).token);
  const confirm = async (id = ana) =>
    station.send(`/api/gate-access/people/${id}/face`, await portrait());
  const same = async () => faceAnswerSchema.parse(await (await confirm()).json()).same;
  const listed = async () =>
    gateListSchema
      .parse(await (await station.send('/api/gate-access/list')).json())
      .people.find(({ id }) => id === ana)?.face;
  return { ...plant, ana, accept, choose, confirm, same, listed };
}

test('only the person in front counts, and Amazon has to be 95 sure', async () => {
  const { same, listed } = await start();
  expect(await listed()).toBe(true);
  expect(await same()).toBe(true);
  expect(asked).toHaveLength(1);
  expect(asked[0]?.SimilarityThreshold).toBe(95);
  const photo = Buffer.from(asked[0]?.SourceImage.Bytes ?? '', 'base64');
  expect((await sharp(photo).metadata()).format).toBe('jpeg');

  answer = faces([], [0.3]);
  expect(await same()).toBe(false);
  // The owner of the badge is behind someone else.
  answer = faces([0.1], [0.3]);
  expect(await same()).toBe(false);
  answer = faces([0.3], [0.1]);
  expect(await same()).toBe(true);
  // Nobody in one of the pictures.
  answer = { status: 400, body: { __type: 'InvalidParameterException', message: 'No face' } };
  expect(await same()).toBe(false);
});

test('nothing goes to Amazon unless the plant and the person say yes', async () => {
  const { accept, choose, confirm, listed } = await start();
  const other = await start();
  expect((await confirm(other.ana)).status).toBe(404);

  await accept(false);
  expect(await listed()).toBe(false);
  expect((await confirm()).status).toBe(404);

  await accept(true);
  await choose({ ...settings, face: false });
  expect(await listed()).toBe(false);
  expect((await confirm()).status).toBe(404);
  expect(asked).toHaveLength(0);
});

test('a problem of Amazon is not an answer about the person', async () => {
  const { confirm } = await start();
  answer = { status: 400, body: { __type: 'AccessDeniedException', message: 'No' } };
  expect((await confirm()).status).toBe(500);
});

test('a station cannot ask without end', async () => {
  const { confirm } = await start();
  const all = await Promise.all(Array.from({ length: 33 }, () => confirm()));
  expect(all.filter(({ status }) => status === 429)).toHaveLength(3);
  expect(asked).toHaveLength(30);
});

test('without a key, the manager sees that it is not available', async () => {
  const closed = await createApp(testEnv());
  await closed.listen(0, '127.0.0.1');
  try {
    const { browser } = await newPlant(closed, owner);
    const response = await browser.send('/api/station-settings');
    expect(stationStateSchema.parse(await response.json()).faceReady).toBe(false);
  } finally {
    await closed.close();
  }
});

test('someone who leaves takes the permission along', async () => {
  const { id, ana, browser } = await start();
  const open = async () =>
    (
      await owner.query(
        `select 1 from face_permissions where company_id = $1 and person_id = $2 and withdrawn_at is null`,
        [id, ana],
      )
    ).rows.length;
  expect(await open()).toBe(1);
  await browser.send(`/api/people/${ana}/leave`, {});
  expect(await open()).toBe(0);
});
