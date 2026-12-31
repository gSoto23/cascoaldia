import { decide } from '@radarepp/rules';
import {
  type Connection,
  connectionSchema,
  type EntryInput,
  entriesSchema,
  gateListSchema,
  LINK_HEADER,
  MAX_ENTRIES,
  PAGE,
  pairingSchema,
  phonesSchema,
  stationSettingsSchema,
} from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, inject, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { exampleCourse } from '../src/db/seed-course.js';
import { createManager } from '../src/db/seed.js';
import { addDays, today } from '../src/today.js';
import { Browser, testEnv } from './browser.js';
import { readMail } from './mailbox.js';

const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

/** A plant with a helmet for its only position, two people and a phone at the gate. */
async function newPlant() {
  const companyId = randomUUID();
  const email = `${companyId}@planta-ejemplo.test`;
  await owner.query('insert into companies (id, slug, name) values ($1, $2, $3)', [
    companyId,
    companyId,
    'Planta',
  ]);
  await createManager(drizzle(owner), { name: 'Karla Méndez', email, password, companyId });
  const manager = new Browser(await app.getUrl(), password, companyId);
  await manager.signIn(email);

  const create = async (path: string, body: unknown) => {
    const response = await manager.send(path, body);
    expect([path, response.status]).toEqual([path, 201]);
    return ((await response.json()) as { id: string }).id;
  };
  const helmet = await create('/api/equipment', {
    name: 'Casco',
    picture: 'helmet',
    lifeDays: 365,
    sized: false,
    doTip: '',
    dontTip: '',
  });
  const position = await create('/api/positions', { name: 'Bodega', equipmentIds: [helmet] });
  let number = 199_990_000;
  const addPerson = (name: string) =>
    create('/api/people', {
      idNumber: String(++number),
      name,
      positionId: position,
      sizes: {},
      emergency: null,
    });
  const [ana, beto] = [await addPerson('Ana Uno'), await addPerson('Beto Dos')];

  const pair = async (name = 'Portería principal') =>
    pairingSchema.parse(await (await manager.send('/api/gate-phones', { name })).json()).token;
  const withToken = async (token: string) => {
    const phone = new Browser(await app.getUrl(), '', companyId);
    phone.headers = { [LINK_HEADER]: token };
    return phone;
  };
  const connect = async () => {
    const guest = await withToken(await pair());
    const response = await guest.send('/api/gate-connect', {});
    const connection: Connection = connectionSchema.parse(await response.json());
    return withToken(connection.token);
  };
  const entry = (change: Partial<EntryInput> = {}): EntryInput => ({
    id: randomUUID(),
    personId: ana,
    passed: true,
    reasons: [],
    scannedAt: new Date().toISOString(),
    listMadeAt: new Date().toISOString(),
    ...change,
  });
  return {
    companyId,
    email,
    manager,
    helmet,
    position,
    ana,
    beto,
    create,
    pair,
    withToken,
    connect,
    entry,
    list: async (phone: Browser) =>
      gateListSchema.parse(await (await phone.send('/api/gate-access/list')).json()),
    phones: async () =>
      phonesSchema.parse(await (await manager.send('/api/gate-phones')).json()).phones,
    entries: async (day = '') =>
      entriesSchema.parse(await (await manager.send(`/api/entries${day}`)).json()),
  };
}

const record = async (phone: Browser, entries: EntryInput[]) =>
  (await phone.send('/api/gate-access/entries', { entries })).status;

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

describe('phones', () => {
  test('the code of the QR connects one phone, once', async () => {
    const plant = await newPlant();
    const code = await plant.pair();
    const guest = await plant.withToken(code);
    expect(await plant.phones()).toMatchObject([{ name: 'Portería principal', connected: false }]);

    // It is not a token yet: it opens nothing by itself.
    expect((await guest.send('/api/gate-access/list')).status).toBe(401);
    const answers = await Promise.all([1, 2, 3].map(() => guest.send('/api/gate-connect', {})));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 401, 401]);
    const accepted = answers.find(({ status }) => status === 200);
    const connection = connectionSchema.parse(await accepted?.json());
    expect(connection).toMatchObject({ plant: 'Planta', phone: 'Portería principal' });
    expect(connection.token).not.toBe(code);

    expect((await guest.send('/api/gate-access/list')).status).toBe(401);
    const phone = await plant.withToken(connection.token);
    expect((await phone.send('/api/gate-access/list')).status).toBe(200);
    const [listed] = await plant.phones();
    expect(listed?.connected).toBe(true);
    expect(listed?.lastSeenAt).not.toBeNull();
  });

  test('a code expires, and the database never holds a secret', async () => {
    const plant = await newPlant();
    const code = await plant.pair();
    const { rows } = await owner.query('select * from gate_phones where company_id = $1', [
      plant.companyId,
    ]);
    expect(JSON.stringify(rows)).not.toContain(code.split('.')[1]);
    await owner.query(
      `update gate_phones set expires_at = now() - interval '1 minute' where company_id = $1`,
      [plant.companyId],
    );
    const guest = await plant.withToken(code);
    expect((await guest.send('/api/gate-connect', {})).status).toBe(401);
    expect(await plant.phones()).toEqual([]);
  });

  test('a disconnected phone gets nothing more, and leaves its entries', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    expect(await record(phone, [plant.entry()])).toBe(204);
    const [listed] = await plant.phones();
    const path = `/api/gate-phones/${listed?.id ?? ''}`;
    expect((await plant.manager.send(path, undefined, 'DELETE')).status).toBe(204);
    expect((await plant.manager.send(path, undefined, 'DELETE')).status).toBe(404);

    expect((await phone.send('/api/gate-access/list')).status).toBe(401);
    expect(await record(phone, [plant.entry()])).toBe(401);
    expect(await plant.phones()).toEqual([]);
    expect((await plant.entries()).entries).toMatchObject([{ phone: 'Portería principal' }]);
  });

  test('a phone opens nothing of the manager, and the manager needs a session', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    for (const path of ['/api/people', '/api/entries', '/api/gate-phones', '/api/permits']) {
      expect([path, (await phone.send(path)).status]).toEqual([path, 401]);
    }
    expect((await phone.send('/api/gate-phones', { name: 'Otro' })).status).toBe(401);
    for (const token of ['', 'x', `${plant.companyId}.${'a'.repeat(43)}`]) {
      const stranger = await plant.withToken(token);
      expect((await stranger.send('/api/gate-access/list')).status).toBe(401);
      expect((await stranger.send('/api/gate-connect', {})).status).toBe(401);
    }
  });
});

describe('the list', () => {
  test('brings the least, and the rule gives with it the same answer as the server', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const { people } = await plant.list(phone);
    expect(Object.keys(people[0] ?? {}).sort()).toEqual([
      'badge',
      'courses',
      'detail',
      'equipment',
      'face',
      'id',
      'inductionExpiresOn',
      'name',
      'permits',
      'photoId',
      'training',
    ]);

    // The code itself never travels, only something to compare it with.
    const { rows } = await owner.query<{ badge_code: string }>(
      'select badge_code from people where id = $1',
      [plant.ana],
    );
    const code = rows[0]?.badge_code ?? '';
    const ana = people.find(({ id }) => id === plant.ana);
    expect(ana?.badge).toBe(createHash('sha256').update(code).digest('hex'));
    expect(JSON.stringify(people)).not.toContain(code);
    if (!ana) throw new Error('Ana is not on the list');
    expect(decide(ana, today())).toEqual({
      passes: false,
      reasons: [{ code: 'induction_missing' }, { code: 'equipment_missing', name: 'Casco' }],
    });
  });

  test('brings only the courses needed to enter, and they stop someone', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    for (const [name, required] of [
      ['Montacargas', true],
      ['Primeros auxilios', false],
    ] as const) {
      const course = await plant.create('/api/courses', {
        name,
        required,
        positionIds: [plant.position],
      });
      const input = { replaces: 0, content: exampleCourse };
      expect((await plant.manager.send(`/api/courses/${course}`, input, 'PUT')).status).toBe(204);
    }
    const { people } = await plant.list(phone);
    const ana = people.find(({ id }) => id === plant.ana);
    if (!ana) throw new Error('Ana is not on the list');
    expect(ana.courses).toEqual([{ name: 'Montacargas', expiresOn: null }]);
    expect(decide(ana, today()).reasons).toContainEqual({
      code: 'course_missing',
      name: 'Montacargas',
    });
  });

  test('a contractor brings the dates of its company, and someone who left is not there', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const contractor = await plant.create('/api/contractors', {
      name: 'Taller Inventado',
      legalId: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      requirements: ['work_risk'],
    });
    const person = randomUUID();
    await owner.query(
      `insert into people (id, company_id, kind, name, position_id, badge_code)
       values ($1::uuid, $2, 'contractor', 'Carla Tres', $3, $1::text)`,
      [person, plant.companyId, plant.position],
    );
    await owner.query(
      `insert into contractor_workers
         (company_id, contractor_id, name, job, person_id, starts_on, ends_on)
       values ($1, $2, 'Carla Tres', 'Pintura', $3, $4, $4)`,
      [plant.companyId, contractor, person, today()],
    );
    const carla = async () => (await plant.list(phone)).people.find(({ id }) => id === person);
    expect(await carla()).toMatchObject({
      detail: 'Taller Inventado',
      permits: [
        {
          startsOn: today(),
          endsOn: today(),
          papers: [{ kind: 'work_risk', expiresOn: null }],
          onPayroll: false,
        },
      ],
    });
    await plant.manager.send(`/api/people/${person}/leave`, {});
    expect(await carla()).toBeUndefined();
  });

  test('gives the small photo of its own people, and of nobody else', async () => {
    const [plant, other] = [await newPlant(), await newPlant()];
    const image = { width: 800, height: 1000, channels: 3, background: '#987' } as const;
    const photo = await sharp({ create: image }).jpeg().toBuffer();
    await plant.manager.send(`/api/people/${plant.ana}/photo`, photo, 'PUT');
    const phone = await plant.connect();
    const photoId = (await plant.list(phone)).people.find(({ id }) => id === plant.ana)?.photoId;
    const path = `/api/gate-access/photos/${photoId ?? ''}`;
    const answer = await phone.send(path);
    expect(answer.headers.get('content-type')).toBe('image/webp');
    expect((await sharp(await answer.arrayBuffer()).metadata()).width).toBe(192);
    expect((await (await other.connect()).send(path)).status).toBe(404);
  });
});

describe('entries', () => {
  test('sending the same ones again saves them once', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const first = plant.entry();
    const second = plant.entry({
      personId: plant.beto,
      passed: false,
      reasons: [{ code: 'equipment_missing', name: 'Casco' }],
    });
    // Without signal the phone does not know what arrived, and sends it all again.
    const answers = await Promise.all([
      record(phone, [first]),
      record(phone, [first, second]),
      record(phone, [second, first]),
    ]);
    expect(answers).toEqual([204, 204, 204]);
    // A later try cannot rewrite what happened.
    expect(await record(phone, [{ ...second, passed: true, reasons: [] }])).toBe(204);

    const { entries } = await plant.entries();
    expect(entries).toHaveLength(2);
    expect(entries.find(({ id }) => id === second.id)).toMatchObject({
      passed: false,
      reasons: second.reasons,
      person: { id: plant.beto, name: 'Beto Dos' },
      oldList: false,
      late: false,
    });
  });

  test('a full queue fits in one request', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const reasons = Array.from({ length: 10 }, (_, i) => ({
      code: 'equipment_missing' as const,
      name: `Equipo de protección número ${i} `.padEnd(60, 'x'),
    }));
    const queue = Array.from({ length: MAX_ENTRIES }, () =>
      plant.entry({ passed: false, reasons }),
    );
    expect(await record(phone, queue)).toBe(204);
    const first = await plant.entries();
    expect(first).toMatchObject({ passed: 0, stopped: MAX_ENTRIES, stillStopped: 1, page: 1 });
    expect(first.entries).toHaveLength(PAGE);
    const all = first.entries.map(({ id }) => id);
    for (const page of [2, 3, 4]) {
      all.push(...(await plant.entries(`?page=${page}&result=stopped`)).entries.map((e) => e.id));
    }
    expect(all.sort()).toEqual(queue.map(({ id }) => id).sort());
    expect((await plant.entries('?result=passed')).entries).toEqual([]);

    // The person solved it: the tries stay, and nobody is stopped any more.
    await record(phone, [plant.entry({ scannedAt: new Date(Date.now() + 1).toISOString() })]);
    expect(await plant.entries()).toMatchObject({ passed: 1, stillStopped: 0 });
  });

  test('many phones at once lose nothing, and the same scan sent three times is one', async () => {
    const plant = await newPlant();
    const phones = [];
    for (let i = 0; i < 5; i++) phones.push(await plant.connect());
    const scans = phones.flatMap((phone) =>
      Array.from({ length: 30 }, () => ({ phone, entry: plant.entry() })),
    );
    const answers = await Promise.all(
      [...scans, ...scans, ...scans].map(({ phone, entry }) => record(phone, [entry])),
    );
    expect(new Set(answers)).toEqual(new Set([204]));
    expect(await plant.entries()).toMatchObject({ passed: scans.length, stopped: 0 });
  });

  test('one strange entry does not block the rest', async () => {
    const [plant, other] = [await newPlant(), await newPlant()];
    const phone = await plant.connect();
    const strange = plant.entry({ personId: other.ana });
    const unknown = plant.entry({
      personId: null,
      passed: false,
      reasons: [{ code: 'unknown_badge' }],
    });
    const future = plant.entry({ scannedAt: '2099-01-01T00:00:00.000Z' });
    expect(await record(phone, [strange, unknown, future, plant.entry()])).toBe(204);
    const { entries } = await plant.entries();
    expect(entries).toHaveLength(4);
    expect(entries.filter(({ person }) => person === null)).toHaveLength(2);
    expect((await other.entries()).entries).toEqual([]);
  });

  test('each one belongs to its day in Costa Rica, and says when the list was old', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const yesterday = addDays(today(), -1);
    const late = plant.entry({
      scannedAt: `${today()}T05:59:00.000Z`,
      listMadeAt: `${addDays(today(), -2)}T05:00:00.000Z`,
    });
    expect(await record(phone, [late])).toBe(204);
    expect((await plant.entries()).entries).toEqual([]);
    expect(await plant.entries(`?day=${yesterday}`)).toMatchObject({
      day: yesterday,
      entries: [{ id: late.id, oldList: true, late: false }],
    });
    // A phone can invent the past, but not when it told it.
    const past = plant.entry({ scannedAt: `${addDays(today(), -9)}T18:00:00.000Z` });
    await record(phone, [past]);
    const { entries } = await plant.entries(`?day=${addDays(today(), -9)}`);
    expect(entries).toMatchObject([{ id: past.id, late: true }]);
    expect((await plant.manager.send('/api/entries?day=ayer')).status).toBe(400);
  });
});

describe('notices', () => {
  const mail = (to: string) => readMail(inject('mailUrl'), to);

  test('each person who does not pass is told once a day, and one who passes is not', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const stopped = (personId: string) =>
      plant.entry({ personId, passed: false, reasons: [{ code: 'induction_missing' }] });
    await record(phone, [stopped(plant.ana), stopped(plant.ana), plant.entry()]);
    await vi.waitFor(async () => {
      expect(await mail(plant.email)).toHaveLength(1);
    }, 5000);
    await record(phone, [stopped(plant.ana)]);
    await record(phone, [stopped(plant.beto)]);
    await vi.waitFor(async () => {
      expect(await mail(plant.email)).toHaveLength(2);
    }, 5000);
    const [last, first] = await mail(plant.email);
    expect(first).toContain('- Ana Uno');
    expect(last).toContain('- Beto Dos');
    expect(last).not.toContain('Ana');
  });

  test('a contractor without its papers is one notice, not one for each person', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const contractor = await plant.create('/api/contractors', {
      name: 'Taller Inventado',
      legalId: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      requirements: ['work_risk'],
    });
    for (const id of [plant.ana, plant.beto]) {
      await owner.query(`update people set kind = 'contractor' where id = $1`, [id]);
      await owner.query(
        `insert into contractor_workers
           (company_id, contractor_id, name, job, person_id, starts_on, ends_on)
         values ($1, $2, 'x', 'x', $3, $4, $4)`,
        [plant.companyId, contractor, id, today()],
      );
      await record(phone, [
        plant.entry({ personId: id, passed: false, reasons: [{ code: 'work_risk' }] }),
      ]);
    }
    await vi.waitFor(async () => {
      expect(await mail(plant.email)).toHaveLength(1);
    }, 5000);
    // Time for a second one that should not exist.
    await new Promise((resolve) => setTimeout(resolve, 500));
    const all = await mail(plant.email);
    expect(all).toHaveLength(1);
    expect(all[0]).toContain('Taller Inventado');
  });
});

describe('the station', () => {
  const record = (phone: Browser, entries: EntryInput[]) =>
    phone.send('/api/gate-access/entries', { entries });

  test('asks for an alert until the manager chooses, and each phone gets the choice', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const read = async () =>
      stationSettingsSchema.parse(await (await plant.manager.send('/api/station-settings')).json());
    expect(await read()).toEqual({
      face: false,
      checks: { helmet: 'warn', vest: 'warn' },
      training: false,
    });

    const choice = {
      face: true,
      checks: { helmet: 'block', gloves: 'warn' },
      training: true,
    } as const;
    for (const input of [choice, choice]) {
      const saved = await plant.manager.send('/api/station-settings', input, 'PUT');
      expect(saved.status).toBe(204);
    }
    expect(await read()).toEqual(choice);
    const list = await plant.list(phone);
    expect(list.checks).toEqual(choice.checks);
    // Nobody accepted it.
    expect(list.people.some(({ face }) => face)).toBe(false);
    expect(list.people[0]?.equipment[0]?.picture).toBe('helmet');

    const wrong = { ...choice, checks: { helmet: 'maybe' } };
    const unknown = { ...choice, checks: { hat: 'warn' } };
    for (const input of [wrong, unknown]) {
      const answer = await plant.manager.send('/api/station-settings', input, 'PUT');
      expect(answer.status).toBe(400);
    }
    // Neither the phone of a guard nor another plant.
    expect((await phone.send('/api/station-settings')).status).toBe(401);
    const other = await newPlant();
    const theirs = await (await other.manager.send('/api/station-settings')).json();
    expect(theirs).toMatchObject({ face: false });
  });

  test('tells who passed with something missing apart from who did not pass', async () => {
    const plant = await newPlant();
    const phone = await plant.connect();
    const unseen = { code: 'equipment_not_seen', name: 'Casco' } as const;
    const entries = [
      plant.entry({ reasons: [unseen] }),
      plant.entry({ reasons: [unseen] }),
      plant.entry({ passed: false, reasons: [unseen] }),
      plant.entry({ personId: plant.beto }),
    ];
    expect((await record(phone, entries)).status).toBe(204);
    await vi.waitFor(async () => {
      const mails = await readMail(inject('mailUrl'), plant.email);
      const text = JSON.stringify(mails);
      expect(text).toContain('Hoy no pasó en la portería');
      expect(text).toContain('le faltaba algo o no se pudo confirmar');
      expect(text).not.toContain('Beto Dos');
      // What was missing stays inside.
      expect(text).not.toContain('Casco');
    });
  });
});
