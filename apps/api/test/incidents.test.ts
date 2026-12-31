import {
  incidentDetailSchema,
  type IncidentInput,
  incidentNoticesSchema,
  incidentsSchema,
  LINK_HEADER,
  linkSchema,
  phoneTokenSchema,
} from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { strFromU8, unzipSync } from 'fflate';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { addDays, addWorkingDays, today } from '../src/today.js';
import { Browser, testEnv } from './browser.js';
import { readMail } from './mailbox.js';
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

const yesterday = addDays(today(), -1);

const what: IncidentInput = {
  occurredOn: yesterday,
  knownOn: today(),
  nature: 'Se perdió un celular con la sesión abierta.',
  data: 'Nombre y cédula',
  actions: 'Se cerró la sesión.',
  contact: 'Oficina de seguridad',
  everyone: true,
  people: [],
  others: '',
};

async function start() {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  const luis = await plant.person('Luis Araya', 'M');
  const { browser } = plant;
  const save = async (change: Partial<IncidentInput> = {}, id: string = randomUUID()) => {
    const { status } = await browser.send(`/api/incidents/${id}`, { ...what, ...change }, 'PUT');
    return { id, status };
  };
  const act = async (id: string, step: string, body: unknown) =>
    (await browser.send(`/api/incidents/${id}/${step}`, body)).status;
  const tell = (id: string, who: string, on = today()) =>
    act(id, 'told', { who, on, how: 'En persona' });
  const one = async (id: string) =>
    incidentDetailSchema.parse(await (await browser.send(`/api/incidents/${id}`)).json());
  const list = async () =>
    incidentsSchema.parse(await (await browser.send('/api/incidents')).json()).incidents;
  const phoneOf = async (person: string) => {
    const phone = new Browser(await app.getUrl(), '', plant.id);
    const link = await browser.send(`/api/people/${person}/induction-link`, {});
    phone.headers = { [LINK_HEADER]: linkSchema.parse(await link.json()).token };
    const created = await phone.send('/api/worker-access/pin', { pin: '2580' });
    phone.headers = { [LINK_HEADER]: phoneTokenSchema.parse(await created.json()).token };
    return async () =>
      incidentNoticesSchema.parse(await (await phone.send('/api/profile/incidents')).json())
        .notices;
  };
  return { ...plant, ana, luis, save, act, tell, one, list, phoneOf };
}

const review = 'Se revisó todo.';

test('an incident goes from what happened to what was learned', async () => {
  const { ana, luis, email, save, act, tell, one, list, phoneOf } = await start();
  const { id, status } = await save({ everyone: false, people: [ana] });
  expect(status).toBe(204);
  const dueOn = addWorkingDays(yesterday, 5);
  expect(await list()).toMatchObject([{ id, dueOn, affected: 1, registeredBy: 'Karla Méndez' }]);
  expect((await one(id)).people).toEqual([{ id: ana, name: 'Ana Mora' }]);

  // The managers are told, without what happened.
  const mail = await vi.waitFor(async () => {
    const [found] = await readMail(inject('mailUrl'), email);
    if (!found) throw new Error('It has not arrived');
    return found;
  });
  expect(mail).toContain('/ajustes/incidentes');
  expect(mail).not.toContain('celular');

  // Nobody sees it until the managers say so, and then only who was affected.
  const [ofAna, ofLuis] = [await phoneOf(ana), await phoneOf(luis)];
  expect(await ofAna()).toEqual([]);
  expect(await act(id, 'end', { outcome: 'closed', review })).toBe(409);
  expect(await tell(id, 'people')).toBe(204);
  expect(await ofAna()).toEqual([
    {
      id,
      occurredOn: yesterday,
      toldOn: today(),
      nature: what.nature,
      data: what.data,
      actions: what.actions,
      contact: what.contact,
    },
  ]);
  expect(await ofLuis()).toEqual([]);

  // What they read does not change any more.
  expect((await save({ nature: 'Otra cosa' }, id)).status).toBe(409);
  expect(await tell(id, 'people')).toBe(409);
  expect(await act(id, 'end', { outcome: 'dismissed', review })).toBe(409);
  expect(await tell(id, 'agency')).toBe(204);
  expect(await act(id, 'end', { outcome: 'closed', review })).toBe(204);
  expect(await act(id, 'end', { outcome: 'closed', review })).toBe(409);
  expect((await one(id)).incident).toMatchObject({
    nature: what.nature,
    peopleTold: { on: today(), by: 'Karla Méndez', how: 'En persona' },
    end: { outcome: 'closed', review },
  });
});

test('it is corrected until someone is told, and saving it twice keeps one', async () => {
  const { ana, luis, save, one, list, act } = await start();
  const { id } = await save();
  expect((await one(id)).incident).toMatchObject({ everyone: true, affected: 2 });
  await save({ everyone: false, people: [luis], others: 'Un contacto' }, id);
  expect(await list()).toHaveLength(1);
  expect((await one(id)).people).toEqual([{ id: luis, name: 'Luis Araya' }]);
  expect(await act(id, 'end', { outcome: 'dismissed', review })).toBe(204);
  expect((await save({ people: [ana] }, id)).status).toBe(409);
});

test('the notice names nobody, and the list says who will see it alone', async () => {
  const { browser, ana, save, phoneOf } = await start();
  await phoneOf(ana);
  const { id } = await save({ others: 'Contacto Inventado' });
  const { text } = await readPdf(await browser.send(`/api/incidents/${id}/notice`));
  expect(text).toContain('Se cerró la sesión.');
  expect(text).not.toContain('Ana Mora');
  expect(text).not.toContain('Contacto Inventado');

  const response = await browser.send(`/api/incidents/${id}/people`);
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const sheet = strFromU8(files['xl/worksheets/sheet2.xml'] ?? new Uint8Array());
  const rows = sheet.split('<row>').map((row) => row.replace(/<[^>]*>/g, ' '));
  expect(rows.find((row) => row.includes('Ana Mora'))).toMatch(/Sí\s+Sí/);
  expect(rows.find((row) => row.includes('Luis Araya'))).toMatch(/Sí\s+No/);
});

test('does not take days that cannot be, nobody, or someone of another account', async () => {
  const { ana, save, tell } = await start();
  const other = await start();
  const tomorrow = addDays(today(), 1);
  expect((await save({ knownOn: tomorrow })).status).toBe(400);
  expect((await save({ occurredOn: today(), knownOn: yesterday })).status).toBe(400);
  expect((await save({ everyone: false })).status).toBe(400);
  expect((await save({ everyone: false, people: [other.ana] })).status).toBe(400);
  const { id } = await save({ everyone: false, people: [ana] });
  expect(await tell(id, 'people', tomorrow)).toBe(400);
  expect(await tell(id, 'people', addDays(yesterday, -1))).toBe(400);
  // From another account it does not exist, and it cannot be taken over.
  expect(await other.tell(id, 'people')).toBe(404);
  expect((await other.save({}, id)).status).toBe(404);
  expect(await other.list()).toEqual([]);
});

test('only for who manages safety', async () => {
  const { id, browser, save } = await start();
  const incident = await save();
  await owner.query(`update managers set role = 'warehouse' where company_id = $1`, [id]);
  for (const path of ['', `/${incident.id}`, `/${incident.id}/notice`, `/${incident.id}/people`]) {
    expect((await browser.send(`/api/incidents${path}`)).status).toBe(403);
  }
  expect((await save()).status).toBe(403);
});
