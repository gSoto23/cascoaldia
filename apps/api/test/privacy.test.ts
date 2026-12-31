import {
  dataRequestsSchema,
  LINK_HEADER,
  linkSchema,
  MAX_OPEN_REQUESTS,
  ownRequestsSchema,
  phoneTokenSchema,
  requestDetailSchema,
  type RequestKind,
  TERMS_VERSION,
} from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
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

/** A plant with Ana, and her phone inside the profile. */
async function start() {
  const plant = await newPlant(app, owner);
  const ana = await plant.person('Ana Mora', 'M');
  const phoneOf = async (person: string) => {
    const phone = new Browser(await app.getUrl(), '', plant.id);
    const link = await plant.browser.send(`/api/people/${person}/induction-link`, {});
    phone.headers = { [LINK_HEADER]: linkSchema.parse(await link.json()).token };
    const created = await phone.send('/api/worker-access/pin', { pin: '2580' });
    phone.headers = { [LINK_HEADER]: phoneTokenSchema.parse(await created.json()).token };
    return phone;
  };
  const phone = await phoneOf(ana);
  const ask = async (kind: RequestKind, detail = '', id: string = randomUUID()) => {
    const { status } = await phone.send('/api/profile/requests', { id, kind, detail });
    return { id, status };
  };
  const own = async () =>
    ownRequestsSchema.parse(await (await phone.send('/api/profile/requests')).json()).requests;
  const list = async () =>
    dataRequestsSchema.parse(await (await plant.browser.send('/api/requests')).json()).requests;
  const act = async (id: string, step: string, body: unknown) =>
    (await plant.browser.send(`/api/requests/${id}/${step}`, body)).status;
  return { ...plant, ana, phone, phoneOf, ask, own, list, act };
}

const done = { outcome: 'done', text: 'Aquí está tu copia.' };

test('the days to answer skip the weekend and do not count the first one', () => {
  // Thursday, Friday, Saturday and Sunday.
  expect(addWorkingDays('2026-12-31', 5)).toBe('2027-01-07');
  expect(addWorkingDays('2027-01-01', 5)).toBe('2027-01-08');
  expect(addWorkingDays('2027-01-02', 5)).toBe('2027-01-08');
  expect(addWorkingDays('2027-01-03', 5)).toBe('2027-01-08');
});

test('a person asks from the profile, and the managers are told without saying who', async () => {
  const { ask, own, list, email } = await start();
  const { id, status } = await ask('copy');
  expect(status).toBe(204);
  // The phone did not get the answer, and sent it again.
  expect((await ask('copy', '', id)).status).toBe(204);
  const dueOn = addWorkingDays(today(), 5);
  expect(await own()).toEqual([
    {
      id,
      kind: 'copy',
      detail: '',
      receivedOn: today(),
      state: 'open',
      dueOn,
      question: null,
      reply: null,
      answer: null,
      answeredOn: null,
    },
  ]);
  expect(await list()).toMatchObject([{ id, name: 'Ana Mora', registeredBy: null }]);
  const mail = await vi.waitFor(async () => {
    const found = await readMail(inject('mailUrl'), email);
    expect(found).toHaveLength(1);
    return found[0] ?? '';
  });
  expect(mail).toContain('/solicitudes');
  expect(mail).not.toContain('Ana');
});

test('a correction says what is wrong, and nobody fills the list', async () => {
  const { ask } = await start();
  expect((await ask('correct')).status).toBe(400);
  const all = await Promise.all(
    Array.from({ length: MAX_OPEN_REQUESTS + 2 }, () => ask('correct', 'Mi nombre está mal')),
  );
  expect(all.filter(({ status }) => status === 204)).toHaveLength(MAX_OPEN_REQUESTS);
  expect(all.filter(({ status }) => status === 409)).toHaveLength(2);
});

test('what is missing is asked once, and the days start again with the reply', async () => {
  const { ask, own, act, phone } = await start();
  const { id } = await ask('correct', 'Mi nombre está mal');
  const reply = async (text: string) =>
    (await phone.send(`/api/profile/requests/${id}/reply`, { text })).status;
  expect(await reply('Sin que pregunten')).toBe(409);
  expect(await act(id, 'question', { text: '¿Cómo se escribe?' })).toBe(204);
  expect(await act(id, 'question', { text: '¿Y el apellido?' })).toBe(409);
  expect(await own()).toMatchObject([{ state: 'waiting', question: '¿Cómo se escribe?' }]);

  const before = addDays(today(), -20);
  await owner.query('update data_requests set received_on = $1, asked_on = $1 where id = $2', [
    before,
    id,
  ]);
  expect(await own()).toMatchObject([{ dueOn: addWorkingDays(before, 5) }]);
  expect(await reply('Anna, con dos enes')).toBe(204);
  expect(await own()).toMatchObject([{ state: 'open', dueOn: addWorkingDays(today(), 5) }]);

  expect(await act(id, 'answer', { outcome: 'refused', text: '' })).toBe(400);
  expect(await act(id, 'answer', { outcome: 'refused', text: 'La cédula dice Ana.' })).toBe(204);
  expect(await act(id, 'answer', done)).toBe(409);
  const [request] = await own();
  expect(request).toMatchObject({ state: 'refused', answer: 'La cédula dice Ana.' });
  // Who answered stays with the managers.
  expect(request).not.toHaveProperty('answeredBy');
});

test('the manager registers what came on paper, also of someone who is not on the list', async () => {
  const { ana, browser, list } = await start();
  const input = {
    id: randomUUID(),
    personId: ana,
    name: 'Otro nombre',
    kind: 'delete',
    detail: 'Ya no trabaja aquí',
    contact: 'ana@example.test',
    receivedOn: addDays(today(), -1),
    identified: true,
  };
  const register = async (change: object) =>
    (await browser.send('/api/requests', { ...input, id: randomUUID(), ...change })).status;
  expect(await register({ identified: false })).toBe(400);
  expect(await register({ contact: '' })).toBe(400);
  expect(await register({ receivedOn: addDays(today(), 1) })).toBe(400);
  expect(await register({ personId: randomUUID() })).toBe(400);
  expect(await register({})).toBe(204);
  expect(await register({ personId: null, name: 'Luis Contacto' })).toBe(204);
  const names = (await list()).map(({ name, registeredBy }) => [name, registeredBy]);
  expect(names.sort()).toEqual([
    ['Ana Mora', 'Karla Méndez'],
    ['Luis Contacto', 'Karla Méndez'],
  ]);
});

test('the copy has everything about the person, and nobody else', async () => {
  const plant = await start();
  const { ana, helmet, id: companyId, phone, ask, act, browser } = plant;
  await phone.send('/api/profile/terms', { version: TERMS_VERSION });
  await phone.send('/api/profile/emergency', { name: 'Luis Contacto', phone: '8888-0000' }, 'PUT');
  await plant.deliver(ana, [helmet]);
  await phone.send('/api/profile/replacements', { equipmentId: helmet, reason: 'broken' });
  const gate = randomUUID();
  await owner.query(
    `insert into gate_phones (company_id, id, name, token_hash, expires_at, created_by)
     values ($1, $2, 'Celular de Pedro', $3, '2099-01-01', 'Karla Méndez')`,
    [companyId, gate, gate],
  );
  await owner.query(
    `insert into gate_entries
       (company_id, id, phone_id, person_id, passed, reasons, scanned_at, list_made_at)
     values ($1, gen_random_uuid(), $2, $3, true, $4, now(), now())`,
    [companyId, gate, ana, JSON.stringify([{ code: 'let_through', name: 'Pedro Guarda' }])],
  );

  const { id } = await ask('copy');
  const own = `/api/profile/requests/${id}/copy`;
  // Not before the plant answers.
  expect((await phone.send(own)).status).toBe(403);
  expect(await act(id, 'answer', done)).toBe(204);
  for (const response of [await phone.send(own), await browser.send(`/api/requests/${id}/copy`)]) {
    const { text, images, name } = await readPdf(response);
    expect(name).toBe('copia-de-datos-personales-ana-mora.pdf');
    for (const said of [
      'Ana Mora',
      '1-9999-0001',
      'Bodega',
      'Casco: ',
      'Se dañó',
      'Pasó El guarda dejó pasar.',
      'Términos y condiciones',
      'No se copia porque es de otra persona.',
      'Una copia de sus datos',
    ]) {
      expect(text).toContain(said);
    }
    for (const other of ['Luis', '8888', 'Pedro']) expect(text).not.toContain(other);
    expect(images).toBeGreaterThan(0);
  }
});

test('a request opens only for who made it, and in its company', async () => {
  const mine = await start();
  const other = await start();
  const { id } = await mine.ask('copy');
  await mine.act(id, 'answer', done);
  const luis = await mine.phoneOf(await mine.person('Luis Araya', ''));
  for (const phone of [luis, other.phone]) {
    expect((await phone.send(`/api/profile/requests/${id}/copy`)).status).toBe(404);
  }
  const second = await mine.ask('correct', 'Mi nombre está mal');
  await mine.act(second.id, 'question', { text: '¿Cómo se escribe?' });
  // It is there, but not for this person to complete.
  const intruder = await luis.send(`/api/profile/requests/${second.id}/reply`, { text: 'Nada' });
  expect(intruder.status).toBe(404);
  expect((await other.browser.send(`/api/requests/${id}`)).status).toBe(404);
  expect(await other.act(id, 'answer', done)).toBe(404);
  const nobody = new Browser(await app.getUrl(), '', mine.id);
  for (const path of ['/api/requests', '/api/profile/requests']) {
    expect((await nobody.send(path)).status).toBe(401);
  }
});

test('the receipt says when it came and what was answered, also after the person left', async () => {
  const { ana, ask, act, browser } = await start();
  const { id } = await ask('delete', 'Ya no quiero estar');
  await act(id, 'answer', { outcome: 'refused', text: 'La ley obliga a guardarlo.' });
  expect((await browser.send(`/api/people/${ana}/leave`, {})).status).toBe(204);
  const detail = requestDetailSchema.parse(
    await (await browser.send(`/api/requests/${id}`)).json(),
  );
  expect(detail.active).toBe(false);
  const { text } = await readPdf(await browser.send(`/api/requests/${id}/receipt`));
  for (const said of ['Recibida el', 'La ley obliga a guardarlo.', 'Karla Méndez', 'PRODHAB']) {
    expect(text).toContain(said);
  }
});
