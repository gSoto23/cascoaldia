import {
  accidentDetailSchema,
  type AccidentFollow,
  type AccidentInput,
  accidentsSchema,
  type AccidentSettings,
  accidentSettingsSchema,
  type AccidentStudy,
} from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomBytes, randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { createManager } from '../src/db/seed.js';
import { addDays, addWorkingDays, today } from '../src/today.js';
import { Browser, testEnv } from './browser.js';
import { readPdf } from './pdf.js';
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

const ago = (days: number) => addDays(today(), -days);

const settings: AccidentSettings = {
  countingFrom: ago(100),
  policy: 'RT-INVENTADA-1',
  workplace: 'Calle Inventada',
  email: 'planta@ejemplo.test',
  phone: '2222-0000',
  representative: 'Karla Méndez, encargada',
};

const study: AccidentStudy = {
  acts: '',
  conditions: 'El piso estaba mojado.',
  roots: 'Nadie revisa la gotera.',
  actions: [{ what: 'Reparar el techo', who: 'Mario Inventado', dueOn: today(), done: false }],
};

const nothing: AccidentFollow = {
  stoppedOn: null,
  returnedOn: null,
  reportedOn: null,
  caseNumber: '',
};

async function start() {
  const plant = await newPlant(app, owner);
  const { browser } = plant;
  const ana = await plant.person('Ana Mora', 'M');
  const what: AccidentInput = {
    occurredOn: ago(10),
    occurredAt: '09:30',
    shift: '6:00 a 14:00',
    place: 'usual',
    where: 'Bodega 2',
    route: '',
    activity: 'Llevaba una caja.',
    story: 'Se resbaló en el piso mojado.',
    equipment: 'yes',
    witnesses: [{ name: 'Testigo Inventado', contact: '8888-0000' }],
    injury: {
      personId: ana,
      form: 'fall',
      agent: 'environment',
      trauma: 'twist',
      bodyParts: ['knee', 'hand'],
      detail: 'Rodilla derecha',
      firstAid: 'Hielo',
      fatal: false,
    },
  };
  const put = async (path: string, body: unknown) =>
    (await browser.send(`/api/accidents/${path}`, body, 'PUT')).status;
  const save = async (change: Partial<AccidentInput> = {}, id: string = randomUUID()) => ({
    id,
    status: await put(id, { ...what, ...change }),
  });
  const list = async () =>
    accidentsSchema.parse(await (await browser.send('/api/accidents')).json());
  const one = async (id: string) =>
    accidentDetailSchema.parse(await (await browser.send(`/api/accidents/${id}`)).json());
  const follow = (id: string, change: Partial<AccidentFollow>) =>
    put(`${id}/follow`, { ...nothing, ...change });
  const read = async (path: string, body?: unknown) =>
    (await readPdf(await browser.send(`/api/accidents/${path}`, body))).text;
  return { plant, browser, ana, what, put, save, list, one, follow, read };
}

test('the days start again with an accident at work, and not with the others', async () => {
  const { put, save, list, browser, follow } = await start();
  expect(await list()).toMatchObject({ days: null, daysWithoutLeave: null, accidents: [] });

  expect(await put('settings', settings)).toBe(204);
  expect(await list()).toMatchObject({ days: 100, daysWithoutLeave: 100 });

  await save({ occurredOn: ago(1), injury: null });
  await save({ occurredOn: ago(2), place: 'commute', route: 'De la casa a la planta' });
  expect((await list()).days).toBe(100);

  const { id } = await save();
  expect(await list()).toMatchObject({ days: 10, daysWithoutLeave: 100 });

  expect(await follow(id, { stoppedOn: ago(9) })).toBe(204);
  expect(await list()).toMatchObject({ days: 10, daysWithoutLeave: 10 });

  const voided = await browser.send(`/api/accidents/${id}/void`, { reason: 'Se repitió' });
  expect(voided.status).toBe(204);
  expect(await list()).toMatchObject({ days: 100, daysWithoutLeave: 100 });
  expect((await save({}, id)).status).toBe(404);
  expect((await save({ occurredOn: addDays(today(), 1) })).status).toBe(400);
});

test('the INS is told in 8 working days, and only of those of the plant', async () => {
  const { plant, what, save, one, follow } = await start();
  const { id } = await save();
  const due = addWorkingDays(ago(10), 8);
  expect((await one(id)).summary.insurerDueOn).toBe(due);
  expect(await follow(id, { reportedOn: ago(11) })).toBe(400);
  expect(await follow(id, { reportedOn: addDays(today(), 1) })).toBe(400);
  expect(await follow(id, { reportedOn: today(), caseNumber: 'CASO-1' })).toBe(204);
  expect((await one(id)).summary.insurerDueOn).toBeNull();

  const contractor = await plant.person('Luis Araya', 'M');
  await owner.query(`update people set kind = 'contractor' where id = $1`, [contractor]);
  const other = await save({ injury: what.injury && { ...what.injury, personId: contractor } });
  expect(await one(other.id)).toMatchObject({
    contractor: true,
    summary: { insurerDueOn: null, person: 'Luis Araya' },
  });
});

test('the lost days are whole days, without the one of the accident nor the one of coming back', async () => {
  const { save, one, follow } = await start();
  const { id } = await save();
  const lost = async (change: Partial<AccidentFollow>) => {
    expect(await follow(id, change)).toBe(204);
    return (await one(id)).summary;
  };
  // The same day: it is counted from the next one.
  expect(await lost({ stoppedOn: ago(10), returnedOn: ago(7) })).toMatchObject({
    lostDays: 2,
    away: false,
  });
  expect(await lost({ stoppedOn: ago(10), returnedOn: ago(9) })).toMatchObject({ lostDays: 0 });
  // Today is also lost for someone who has not come back.
  expect(await lost({ stoppedOn: ago(2) })).toMatchObject({ lostDays: 3, away: true });
  expect(await follow(id, { returnedOn: ago(1) })).toBe(400);
  expect(await follow(id, { stoppedOn: ago(1), returnedOn: ago(2) })).toBe(400);
});

test('a correction cannot leave the days before the accident, nor of nobody', async () => {
  const { save, follow, one } = await start();
  const { id } = await save();
  await follow(id, { stoppedOn: ago(9) });
  expect((await save({ occurredOn: ago(5) }, id)).status).toBe(409);
  expect((await save({ injury: null }, id)).status).toBe(409);
  expect((await save({ where: 'Bodega 3' }, id)).status).toBe(204);
  expect(await one(id)).toMatchObject({
    accident: { where: 'Bodega 3' },
    follow: { stoppedOn: ago(9) },
    registeredBy: 'Karla Méndez',
  });
  const incident = await save({ injury: null });
  expect(await follow(incident.id, { stoppedOn: ago(9) })).toBe(400);
});

test('it is studied, and what was agreed waits until it is done', async () => {
  const { save, put, one } = await start();
  const { id } = await save();
  expect((await one(id)).summary).toMatchObject({ studied: false, actionDueOn: null });
  expect(await put(`${id}/study`, { ...study, conditions: '' })).toBe(400);
  expect(await put(`${id}/study`, study)).toBe(204);
  expect((await one(id)).summary).toMatchObject({ studied: true, actionDueOn: today() });
  const done = { ...study, actions: study.actions.map((action) => ({ ...action, done: true })) };
  expect(await put(`${id}/study`, done)).toBe(204);
  expect((await one(id)).summary.actionDueOn).toBeNull();
  expect(await put(`${randomUUID()}/study`, study)).toBe(404);
});

test('each report carries what its reader needs', async () => {
  const { save, put, read, browser } = await start();
  await put('settings', settings);
  const { id } = await save();
  await put(`${id}/study`, study);

  const insurer = await read(`${id}/insurer`, { iban: 'CR-INVENTADO', nationality: 'Inventada' });
  for (const text of ['RT-INVENTADA-1', 'CR-INVENTADO', 'Ana Mora', 'Rodilla derecha', 'FALTA']) {
    expect(insurer).toContain(text);
  }
  const kept = await owner.query('select a::text as row from accidents a where id = $1', [id]);
  expect(JSON.stringify(kept.rows)).not.toContain('CR-INVENTADO');

  const managers = await read(`${id}/report/managers`);
  for (const text of ['Ana Mora', 'Reparar el techo', 'Nadie revisa la gotera']) {
    expect(managers).toContain(text);
  }
  for (const text of ['Rodilla', 'Hielo', 'Testigo Inventado', '8888-0000', 'Torcedura']) {
    expect(managers).not.toContain(text);
  }
  const full = await read(`${id}/report/full`);
  for (const text of ['Rodilla derecha', 'Hielo', 'Testigo Inventado', 'Casco', 'Inducción']) {
    expect(full).toContain(text);
  }

  const year = await browser.send(`/api/accidents/year/${ago(10).slice(0, 4)}`);
  expect(year.status).toBe(200);
  expect(year.headers.get('content-type')).toContain('spreadsheet');
  expect((await browser.send('/api/accidents/year/1')).status).toBe(400);

  const incident = await save({ injury: null });
  expect((await browser.send(`/api/accidents/${incident.id}/insurer`, {})).status).toBe(400);
  expect(await read(`${incident.id}/report/managers`)).toContain('Nadie salió lesionado');
});

test('another plant and the warehouse see nothing', async () => {
  const { save, plant, what, put, one } = await start();
  const { id } = await save();
  const other = await start();
  expect((await other.browser.send(`/api/accidents/${id}`)).status).toBe(404);
  expect((await other.list()).accidents).toEqual([]);
  expect((await other.save({ injury: what.injury })).status).toBe(400);
  expect((await other.save({}, id)).status).toBe(404);
  expect(await other.follow(id, {})).toBe(404);
  expect((await one(id)).accident.where).toBe('Bodega 2');

  await put('settings', settings);
  const own = await other.browser.send('/api/accidents/settings');
  expect(accidentSettingsSchema.parse(await own.json()).policy).toBe('');

  const email = `${randomUUID()}@planta-ejemplo.test`;
  const password = randomBytes(12).toString('hex');
  await createManager(drizzle(owner), {
    name: 'Bodega Inventada',
    email,
    password,
    companyId: plant.id,
    role: 'warehouse',
  });
  const warehouse = new Browser(await app.getUrl(), password, plant.id);
  await warehouse.signIn(email);
  for (const path of ['', '/settings', `/${id}`, `/${id}/report/managers`]) {
    expect((await warehouse.send(`/api/accidents${path}`)).status).toBe(403);
  }
});
