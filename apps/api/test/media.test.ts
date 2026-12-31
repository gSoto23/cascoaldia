import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  coursesSchema,
  LINK_HEADER,
  linkSchema,
  MAX_MEDIA_GIGABYTES,
  MAX_SPOKEN_A_MONTH,
  MAX_VIDEO_MEGABYTES,
  type Media,
  mediaSchema,
  phoneTokenSchema,
  profileSchema,
  TERMS_VERSION,
} from '@radarepp/schema';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { exampleCourse } from '../src/db/seed-course.js';
import { FilesService } from '../src/files/files.service.js';
import { mediaType } from '../src/induction/media-type.js';
import { Browser, testEnv } from './browser.js';
import { newPlant } from './plant.js';

const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

/** Answers for ElevenLabs, which never takes part in a test. */
let status = 200;
let said: string[] = [];
const voices = createServer((request, response) => {
  const parts: Buffer[] = [];
  request.on('data', (part: Buffer) => parts.push(part));
  request.on('end', () => {
    expect(request.url).toMatch(/^\/v1\/text-to-speech\/voice\?/);
    expect(request.headers['xi-api-key']).toBe('invented');
    said.push((JSON.parse(Buffer.concat(parts).toString()) as { text: string }).text);
    response.writeHead(status).end('ID3 invented voice');
  });
});

beforeAll(async () => {
  await owner.connect();
  await new Promise<void>((resolve) => voices.listen(0, '127.0.0.1', resolve));
  app = await createApp({
    ...testEnv(),
    SPEECH_KEY: 'invented',
    SPEECH_VOICE: 'voice',
    SPEECH_ENDPOINT: `http://127.0.0.1:${(voices.address() as AddressInfo).port}`,
  });
  await app.listen(0, '127.0.0.1');
});

beforeEach(() => {
  status = 200;
  said = [];
});

afterAll(async () => {
  await app.close();
  voices.close();
  await owner.end();
});

/** Larger than what travels at once, so it really arrives in parts. */
const video = Buffer.concat([Buffer.from('\0\0\0\x20ftypisom', 'latin1'), randomBytes(300_000)]);

async function start() {
  const plant = await newPlant(app, owner);
  const { browser } = plant;
  const upload = (file: Buffer, kind = 'video') =>
    browser.send(`/api/course-media/${kind}`, file, 'POST');
  const add = async (file = video, kind = 'video') => {
    const response = await upload(file, kind);
    expect(response.status).toBe(201);
    return mediaSchema.parse(await response.json());
  };
  const speak = (text: string) => browser.send('/api/course-speech', { text });
  const publish = async (media: Media, key = 'plant', replaces = 0) => {
    const lessons = [{ title: 'Mirá', picture: 'other', text: '', doTip: '', dontTip: '', media }];
    const content = { ...exampleCourse, lessons };
    return (await browser.send(`/api/courses/${key}`, { replaces, content }, 'PUT')).status;
  };
  const get = (id: string) => browser.send(`/api/course-media/${id}`);
  const remove = async (id: string) =>
    (await browser.send(`/api/course-media/${id}`, undefined, 'DELETE')).status;
  return { ...plant, upload, add, speak, publish, get, remove };
}

test('a video is saved whole, and a player can ask for a part', async () => {
  const { browser, add, get } = await start();
  const { id, kind } = await add();
  expect(kind).toBe('video');
  const whole = await get(id);
  expect([whole.status, whole.headers.get('content-type')]).toEqual([200, 'video/mp4']);
  expect(Buffer.from(await whole.arrayBuffer()).equals(video)).toBe(true);

  browser.headers = { range: 'bytes=10-19' };
  const part = await get(id);
  expect([part.status, part.headers.get('content-range')]).toEqual([
    206,
    `bytes 10-19/${video.length}`,
  ]);
  expect(Buffer.from(await part.arrayBuffer()).equals(video.subarray(10, 20))).toBe(true);
});

test('a file that arrives in small pieces is saved the same', async () => {
  const files = app.get(FilesService);
  const pieces = Array.from({ length: 40 }, () => randomBytes(1000));
  const key = `${randomUUID()}/courses/${randomUUID()}`;
  await files.saveStream(key, Readable.from(pieces), 40_000, 'video/mp4');
  expect((await files.read(key)).equals(Buffer.concat(pieces))).toBe(true);
});

test('only a video or an audio is accepted, whatever it says it is', async () => {
  const { upload, browser } = await start();
  const page = Buffer.from('<html><script>alert(1)</script></html>');
  expect([(await upload(page)).status, (await upload(page, 'audio')).status]).toEqual([409, 409]);
  // An audio in the place of a video, and a kind that does not exist.
  expect((await upload(Buffer.from('ID3 invented sound'))).status).toBe(409);
  expect((await upload(video, 'page')).status).toBe(400);
  const stranger = new Browser(await app.getUrl(), '', browser.slug);
  expect((await stranger.send('/api/course-media/video', video)).status).toBe(401);
});

test('each kind is known by how it starts', () => {
  const type = (start: string, kind: 'video' | 'audio' = 'audio') =>
    mediaType(Buffer.from(start, 'latin1'), kind);
  expect(type('\0\0\0\x14ftypqt  ', 'video')).toBe('video/mp4');
  expect(type('\x1aE\xdf\xa3 1234567', 'video')).toBe('video/webm');
  expect(type('\0\0\0\x20ftypM4A ')).toBe('audio/mp4');
  expect(type('\xff\xfb\x90\x00 1234567')).toBe('audio/mpeg');
  expect(type('RIFF1234WAVE')).toBe('audio/wav');
  expect(type('OggS12345678')).toBe('audio/ogg');
  // A JPEG also starts with this byte.
  expect(type('\xff\xd8\xff\xe0 1234567')).toBeUndefined();
});

test('a file that is too large is refused before it arrives', async () => {
  const { upload } = await start();
  // Refused by what it announces, so nothing that large has to travel in a test.
  const { port } = new URL(await app.getUrl());
  const refused = await new Promise<number | undefined>((resolve, reject) => {
    const request = httpRequest(
      {
        port,
        host: '127.0.0.1',
        method: 'POST',
        path: '/api/course-media/video',
        headers: { 'content-length': MAX_VIDEO_MEGABYTES * 1024 * 1024 + 1 },
      },
      (response) => {
        resolve(response.statusCode);
        request.destroy();
      },
    );
    request.on('error', reject);
    request.flushHeaders();
  });
  // Without a session it does not even look at the size.
  expect(refused).toBe(401);
  expect((await upload(Buffer.alloc(20 * 1024 * 1024 + 1), 'audio')).status).toBe(413);
});

test('a person plays it with a ticket, which opens nothing else', async () => {
  const plant = await start();
  const { browser, add, publish, person } = plant;
  const media = await add();
  expect(await publish(media)).toBe(204);
  const ana = await person('Ana Mora', 'M');
  const link = await browser.send(`/api/people/${ana}/induction-link`, {});
  const worker = new Browser(await app.getUrl(), '', browser.slug);
  worker.headers = { [LINK_HEADER]: linkSchema.parse(await link.json()).token };
  const pin = await worker.send('/api/worker-access/pin', { pin: '2580' });
  worker.headers = { [LINK_HEADER]: phoneTokenSchema.parse(await pin.json()).token };
  await worker.send('/api/profile/terms', { version: TERMS_VERSION });
  const { own } = profileSchema.parse(await (await worker.send('/api/profile')).json());
  const ticket = own?.course?.lessons[0]?.media?.ticket ?? '';

  // A player sends no token.
  const player = new Browser(await app.getUrl(), '', browser.slug);
  const play = async (one: string) => (await player.send(`/api/lesson-media/${one}`)).status;
  expect(await play(ticket)).toBe(200);
  expect((await player.send(`/api/course-media/${media.id}`)).status).toBe(401);

  const [company = '', id = '', until = '', signature = ''] = ticket.split('.');
  const other = await add();
  const changed = [
    [company, other.id, until, signature],
    [randomUUID(), id, until, signature],
    [company, id, String(Number(until) + 1000), signature],
    [company, id, until, ''],
    [company, id, until],
  ];
  for (const parts of changed) expect(await play(parts.join('.'))).toBe(401);
});

test('nobody uses, sees or removes the files of another company', async () => {
  const [one, other] = [await start(), await start()];
  const media = await other.add();
  expect((await one.get(media.id)).status).toBe(404);
  expect(await one.publish(media)).toBe(400);
  expect(await one.remove(media.id)).toBe(204);
  expect((await other.get(media.id)).status).toBe(200);
  // Nor one that does not exist, or that is something else.
  expect(await one.publish({ id: randomUUID(), kind: 'video' })).toBe(400);
  const own = await one.add();
  expect(await one.publish({ ...own, kind: 'audio' })).toBe(400);
});

test('what is published stays, and the rest can be removed', async () => {
  const { add, publish, get, remove } = await start();
  const [shown, unused] = [await add(), await add()];
  await publish(shown);
  expect([await remove(shown.id), await remove(unused.id)]).toEqual([204, 204]);
  expect([(await get(shown.id)).status, (await get(unused.id)).status]).toEqual([200, 404]);
  expect(await publish(unused, 'plant', 1)).toBe(400);
  // Still there for those who learned with the version before.
  expect(await publish(await add(), 'plant', 1)).toBe(204);
  await remove(shown.id);
  expect((await get(shown.id)).status).toBe(200);
});

test('a company does not fill the store', async () => {
  const { id, upload } = await start();
  await owner.query(
    `insert into course_media (company_id, kind, type, size, ready)
     select $1, 'video', 'video/mp4', 1024 * 1024 * 1024, true from generate_series(1, $2)`,
    [id, MAX_MEDIA_GIGABYTES],
  );
  const response = await upload(video);
  expect([response.status, await response.json()]).toEqual([409, { code: 'MEDIA_FULL' }]);
});

test('a text becomes a voice, until the month runs out', async () => {
  const { id, browser, speak, get, publish, remove } = await start();
  const list = coursesSchema.parse(await (await browser.send('/api/courses')).json());
  expect(list.speech).toBe(true);
  const media = mediaSchema.parse(await (await speak('Usá tu casco.')).json());
  expect(media).toMatchObject({ kind: 'audio', says: 'Usá tu casco.' });
  expect(said).toEqual(['Usá tu casco.']);
  const voice = await get(media.id);
  expect(voice.headers.get('content-type')).toBe('audio/mpeg');
  expect(await voice.text()).toBe('ID3 invented voice');
  expect(await publish(media)).toBe(204);

  // Removing one does not give its letters back: it was paid.
  const long = 'a'.repeat(1500);
  const extra = mediaSchema.parse(await (await speak(long)).json());
  await remove(extra.id);
  await owner.query(
    `insert into course_media (company_id, kind, type, size, spoken) values ($1, 'audio', 'audio/mpeg', 0, $2)`,
    [id, MAX_SPOKEN_A_MONTH - 2000],
  );
  said = [];
  const response = await speak(long);
  expect([response.status, await response.json()]).toEqual([409, { code: 'SPEECH_FULL' }]);
  expect(said).toEqual([]);
});

test('a voice that is not made is said clearly, and never shown', async () => {
  const { id, speak } = await start();
  status = 500;
  const response = await speak('Usá tu casco.');
  expect([response.status, await response.json()]).toEqual([409, { code: 'SPEECH_FAILED' }]);
  const { rows } = await owner.query<{ ready: boolean }>(
    'select ready from course_media where company_id = $1',
    [id],
  );
  expect(rows).toEqual([{ ready: false }]);
});
