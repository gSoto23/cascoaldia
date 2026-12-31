import {
  contractorAccessSchema,
  contractorDetailSchema,
  type ContractorInput,
  contractorsSchema,
  LINK_HEADER,
  linkSchema,
  peopleSchema,
  type PermitInput,
  permitsSchema,
  personDetailSchema,
  type Requirement,
} from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { requirementStates } from '../src/contractors/standing.js';
import { createManager } from '../src/db/seed.js';
import { addDays, today } from '../src/today.js';
import { Browser, testEnv } from './browser.js';

const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

const pdf = Buffer.from('%PDF-1.4\n% Invented document\n%%EOF\n');
const nextYear = () => addDays(today(), 365);

/** A plant with one position, and one contractor that must show what `requirements` says. */
async function newPlant(requirements: Requirement[] = ['work_risk', 'liability']) {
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
    lifeDays: 730,
    sized: false,
    doTip: '',
    dontTip: '',
  });
  const position = await create('/api/positions', { name: 'Soldadura', equipmentIds: [helmet] });
  const input: ContractorInput = {
    name: 'Taller Inventado',
    legalId: '3-000-000000',
    contactName: 'Ana Inventada',
    contactEmail: 'ana@taller-ejemplo.test',
    contactPhone: '',
    requirements,
  };
  const contractor = await create('/api/contractors', input);
  const detail = async (id = contractor) =>
    contractorDetailSchema.parse(await (await manager.send(`/api/contractors/${id}`)).json());
  const permits = async () =>
    permitsSchema.parse(await (await manager.send('/api/permits')).json()).permits;

  let number = 199_990_000;

  return {
    companyId,
    manager,
    create,
    helmet,
    position,
    input,
    contractor,
    detail,
    permits,
    problems: async () => (await permits()).map((permit) => permit.problems),
    /** Someone new, already authorized. */
    async worker(name: string, change: Partial<PermitInput> = {}, of = contractor) {
      const idNumber = change.idNumber ?? String(++number);
      const id = await create(`/api/contractors/${of}/workers`, {
        idNumber,
        name,
        job: 'Soldador',
      });
      const permit = {
        startsOn: today(),
        endsOn: nextYear(),
        areas: 'Taller',
        positionId: position,
        idNumber,
        ...change,
      };
      const path = `/api/contractor-workers/${id}/permit`;
      expect((await manager.send(path, permit, 'PUT')).status).toBe(204);
      const personId = (await detail(of)).workers.find((one) => one.id === id)?.personId ?? '';
      return { id, personId, idNumber };
    },
    /** A document the manager uploads and approves. */
    async document(kind: Requirement, expiresOn = nextYear(), personIds: string[] = []) {
      const id = await create(
        `/api/contractors/${contractor}/documents?kind=${kind}&expiresOn=${expiresOn}`,
        pdf,
      );
      const path = `/api/contractor-documents/${id}/approval`;
      expect((await manager.send(path, { expiresOn, personIds })).status).toBe(204);
      return id;
    },
    /** The contractor, with the link the manager sent. */
    async guest(id = contractor) {
      const response = await manager.send(`/api/contractors/${id}/link`, {});
      const { token } = linkSchema.parse(await response.json());
      const guest = new Browser(await app.getUrl(), '', companyId);
      guest.headers = { [LINK_HEADER]: token };
      const access = async () =>
        contractorAccessSchema.parse(await (await guest.send('/api/contractor-access')).json());
      return { guest, token, access };
    },
  };
}

/** Time goes by: the document is now expired. */
const expire = (id: string) =>
  owner.query('update contractor_documents set expires_on = $2 where id = $1', [
    id,
    addDays(today(), -1),
  ]);

const upload = (kind: string, expiresOn = nextYear()) =>
  `/api/contractor-access/documents?kind=${kind}&expiresOn=${expiresOn}`;

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

describe('the rule', () => {
  const document = (kind: Requirement, expiresOn: string, status = 'approved' as const) => ({
    id: `${kind}-${expiresOn}`,
    kind,
    expiresOn,
    status,
  });

  test('a document works until the end of its last day', () => {
    const state = (expiresOn: string) =>
      requirementStates(['work_risk'], [document('work_risk', expiresOn)], '2026-05-10')[0]?.state;
    expect(state('2026-05-09')).toBe('expired');
    expect(state('2026-05-10')).toBe('valid');
  });

  test('what is not required does not stop anyone', () => {
    expect(requirementStates([], [document('ccss', '2020-01-01')], '2026-05-10')).toEqual([]);
  });
});

describe('documents', () => {
  test('an expired policy stops everyone, and renewing it lets them in again', async () => {
    const plant = await newPlant();
    const { manager, detail } = plant;
    for (const name of ['Ana Uno', 'Beto Dos', 'Carla Tres']) await plant.worker(name);
    const everyone = (problems: string[]) => [problems, problems, problems];
    expect(await plant.problems()).toEqual(everyone(['work_risk', 'liability']));

    const policy = await plant.document('work_risk');
    await plant.document('liability');
    expect(await plant.problems()).toEqual(everyone([]));

    await expire(policy);
    expect(await plant.problems()).toEqual(everyone(['work_risk']));
    expect((await detail()).requirements[0]).toMatchObject({ state: 'expired' });

    // The company renews it with its link. Until the manager approves it, nothing changes.
    const { guest, access } = await plant.guest();
    expect((await guest.send(upload('work_risk'), pdf)).status).toBe(204);
    expect((await access()).requirements[0]).toMatchObject({ state: 'expired', waiting: true });
    expect(await plant.problems()).toEqual(everyone(['work_risk']));

    const renewed = (await detail()).documents.find((one) => one.status === 'pending');
    const approval = { expiresOn: nextYear(), personIds: [] };
    await manager.send(`/api/contractor-documents/${renewed?.id ?? ''}/approval`, approval);
    expect(await plant.problems()).toEqual(everyone([]));
  });

  test('a returned document says why, and does not take away the current one', async () => {
    const plant = await newPlant(['work_risk']);
    await plant.worker('Ana Uno');
    await plant.document('work_risk');
    const { guest, access } = await plant.guest();
    await guest.send(upload('work_risk'), pdf);
    const pending = (await plant.detail()).documents.find((one) => one.status === 'pending');
    const path = `/api/contractor-documents/${pending?.id ?? ''}/return`;
    expect((await plant.manager.send(path, { reason: 'No se lee la fecha' })).status).toBe(204);

    expect((await access()).requirements[0]).toMatchObject({
      state: 'valid',
      waiting: false,
      returned: 'No se lee la fecha',
    });
    expect(await plant.problems()).toEqual([[]]);
  });

  test('approving by mistake can be undone', async () => {
    const plant = await newPlant(['work_risk']);
    await plant.worker('Ana Uno');
    const id = await plant.document('work_risk');
    await plant.manager.send(`/api/contractor-documents/${id}/return`, { reason: 'Era de otra' });
    expect(await plant.problems()).toEqual([['work_risk']]);
    const approval = { expiresOn: nextYear(), personIds: [] };
    const path = `/api/contractor-documents/${id}/approval`;
    expect((await plant.manager.send(path, approval)).status).toBe(404);
  });

  test('another one sent before the review takes its place', async () => {
    const plant = await newPlant();
    const { guest } = await plant.guest();
    await guest.send(upload('work_risk'), pdf);
    await guest.send(upload('work_risk'), pdf);
    expect((await plant.detail()).documents).toHaveLength(1);
  });

  test('a PDF is only downloaded, and a photo loses its hidden data', async () => {
    const plant = await newPlant();
    const { guest } = await plant.guest();
    const photo = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#eee' },
    })
      .withExif({ IFD0: { Artist: 'Persona Inventada' } })
      .jpeg()
      .toBuffer();
    await guest.send(upload('work_risk'), pdf);
    await guest.send(upload('liability'), photo);
    const file = async (kind: string) => {
      const id = (await plant.detail()).documents.find((one) => one.kind === kind)?.id ?? '';
      return plant.manager.send(`/api/contractor-documents/${id}/file`);
    };
    const policy = await file('work_risk');
    expect(policy.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(Buffer.from(await policy.arrayBuffer())).toEqual(pdf);
    const image = await sharp(await (await file('liability')).arrayBuffer()).metadata();
    expect(image).toMatchObject({ format: 'jpeg', width: 2200 });
    expect(image.exif).toBeUndefined();
  });

  test('refuses what is not a document, is too large, is expired or was not asked for', async () => {
    const plant = await newPlant(['work_risk']);
    const { guest } = await plant.guest();
    const status = async (path: string, body: unknown) => (await guest.send(path, body)).status;
    expect(await status(upload('work_risk'), Buffer.from('<html>'))).toBe(409);
    expect(await status(upload('work_risk', addDays(today(), -1)), pdf)).toBe(400);
    expect(await status(upload('ccss'), pdf)).toBe(400);
    const heavy = Buffer.concat([pdf, Buffer.alloc(10 * 1024 * 1024)]);
    expect(await status(upload('work_risk'), heavy)).toBe(413);
    expect((await plant.detail()).documents).toEqual([]);
  });
});

describe('people of a contractor', () => {
  test('the payroll has to name each person', async () => {
    const plant = await newPlant(['payroll']);
    const ana = await plant.worker('Ana Uno');
    const beto = await plant.worker('Beto Dos');
    const payroll = await plant.document('payroll', nextYear(), [ana.personId]);
    expect(await plant.problems()).toEqual([[], ['not_on_payroll']]);

    // Found later on the same document.
    const approval = { expiresOn: nextYear(), personIds: [ana.personId, beto.personId] };
    await plant.manager.send(`/api/contractor-documents/${payroll}/approval`, approval);
    expect(await plant.problems()).toEqual([[], []]);
  });

  test('someone who changes company stays the same person, with badge and history', async () => {
    const plant = await newPlant([]);
    const first = await plant.worker('Ana Uno');
    const check = { id: randomUUID(), equipmentIds: [plant.helmet], validUntil: nextYear() };
    await plant.manager.send(`/api/people/${first.personId}/checks`, check);
    const other = await plant.create('/api/contractors', { ...plant.input, name: 'Otro Taller' });
    const second = await plant.worker('Ana Uno', { idNumber: first.idNumber }, other);

    expect(second.personId).toBe(first.personId);
    expect(await plant.permits()).toHaveLength(2);
    const { people } = peopleSchema.parse(await (await plant.manager.send('/api/people')).json());
    expect(people).toHaveLength(1);

    const removed = await plant.manager.send(
      `/api/contractor-workers/${first.id}`,
      undefined,
      'DELETE',
    );
    expect(removed.status).toBe(204);
    expect((await plant.permits()).map((permit) => permit.contractor.id)).toEqual([other]);
    const person = personDetailSchema.parse(
      await (await plant.manager.send(`/api/people/${first.personId}`)).json(),
    );
    expect(person.deliveries).toHaveLength(1);
  });

  test('their equipment is checked without a signature, only for contractors', async () => {
    const plant = await newPlant([]);
    const { personId } = await plant.worker('Ana Uno');
    const employee = await plant.create('/api/people', {
      name: 'Luis Planta',
      idNumber: '199990500',
      sizes: {},
      emergency: null,
      positionId: plant.position,
    });
    const check = () => ({
      id: randomUUID(),
      equipmentIds: [plant.helmet],
      validUntil: nextYear(),
    });
    const send = async (id: string) =>
      (await plant.manager.send(`/api/people/${id}/checks`, check())).status;
    expect(await send(personId)).toBe(204);
    expect(await send(employee)).toBe(400);

    const { person, deliveries } = personDetailSchema.parse(
      await (await plant.manager.send(`/api/people/${personId}`)).json(),
    );
    expect(person).toMatchObject({ kind: 'contractor', idNumber: '199990001', sizes: {} });
    expect(person.equipment[0]?.expiresOn).toBe(nextYear());
    expect(deliveries[0]).toMatchObject({ kind: 'checked', deliveredBy: 'Karla Méndez' });
  });

  test('the cédula of someone who works for the plant is refused', async () => {
    const plant = await newPlant([]);
    const idNumber = '199990600';
    const employee = {
      idNumber,
      name: 'Luis Planta',
      sizes: {},
      emergency: null,
      positionId: plant.position,
    };
    await plant.create('/api/people', employee);
    const worker = { idNumber, name: 'Luis Planta', job: 'Pintor' };
    const id = await plant.create(`/api/contractors/${plant.contractor}/workers`, worker);
    const permit = { startsOn: today(), endsOn: nextYear(), areas: 'Taller' };
    const authorize = (own: string | null) =>
      plant.manager.send(
        `/api/contractor-workers/${id}/permit`,
        { ...permit, positionId: plant.position, idNumber: own },
        'PUT',
      );
    const refused = await authorize(idNumber);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ code: 'ID_NUMBER_TAKEN' });
    expect((await authorize(null)).status).toBe(400);
    expect(await plant.permits()).toEqual([]);
  });

  test('nobody waits twice, and a second permit replaces the first', async () => {
    const plant = await newPlant([]);
    const path = `/api/contractors/${plant.contractor}/workers`;
    const beto = { idNumber: '1-9999-0300', name: 'Beto Dos', job: 'Pintor' };
    await plant.create(path, beto);
    expect((await plant.manager.send(path, { ...beto, idNumber: '199990300' })).status).toBe(409);

    const first = await plant.worker('Ana Uno');
    const second = await plant.worker('Ana Uno', { idNumber: first.idNumber });
    expect(second.personId).toBe(first.personId);
    expect(await plant.permits()).toHaveLength(1);
  });

  test('someone who leaves the plant no longer has a permit', async () => {
    const plant = await newPlant([]);
    const { personId } = await plant.worker('Ana Uno');
    await plant.manager.send(`/api/people/${personId}/leave`, {});
    expect(await plant.permits()).toEqual([]);
  });

  test('coming back with another company does not bring the old permit back', async () => {
    const plant = await newPlant([]);
    const first = await plant.worker('Ana Uno');
    await plant.manager.send(`/api/people/${first.personId}/leave`, {});
    const other = await plant.create('/api/contractors', { ...plant.input, name: 'Otro Taller' });
    const second = await plant.worker('Ana Uno', { idNumber: first.idNumber }, other);
    expect(second.personId).toBe(first.personId);
    expect((await plant.permits()).map((permit) => permit.contractor.id)).toEqual([other]);
  });
});

describe('the link', () => {
  test('shows only what belongs to the contractor', async () => {
    const plant = await newPlant(['work_risk']);
    await plant.create('/api/contractors', { ...plant.input, name: 'Competencia Inventada' });
    await plant.worker('Ana Uno', { areas: 'Bodega secreta' });
    const { guest, access } = await plant.guest();
    expect(
      (
        await guest.send('/api/contractor-access/workers', {
          idNumber: '199990300',
          name: 'Beto Dos',
          job: 'Pintor',
        })
      ).status,
    ).toBe(204);
    expect((await access()).workers.map((worker) => worker.name)).toEqual(['Ana Uno', 'Beto Dos']);
    const seen = await (await guest.send('/api/contractor-access')).text();
    for (const secret of ['Competencia', 'secreta', 'Karla', 'ana@']) {
      expect(seen).not.toContain(secret);
    }
  });

  test('can take back a name nobody authorized, and no other', async () => {
    const plant = await newPlant([]);
    const authorized = await plant.worker('Ana Uno');
    const waiting = await plant.create(`/api/contractors/${plant.contractor}/workers`, {
      idNumber: '199990300',
      name: 'Beto Dos',
      job: 'Pintor',
    });
    const other = await plant.create('/api/contractors', { ...plant.input, name: 'Otro Taller' });
    const { guest: stranger } = await plant.guest(other);
    const { guest } = await plant.guest();
    const remove = async (who: Browser, id: string) =>
      (await who.send(`/api/contractor-access/workers/${id}`, undefined, 'DELETE')).status;
    expect(await remove(stranger, waiting)).toBe(404);
    expect(await remove(guest, authorized.id)).toBe(404);
    expect(await remove(guest, waiting)).toBe(204);
  });

  test('stops working when it expires, is turned off or is replaced', async () => {
    const plant = await newPlant();
    const status = async (guest: Browser) => (await guest.send('/api/contractor-access')).status;
    const first = await plant.guest();
    const second = await plant.guest();
    expect([await status(first.guest), await status(second.guest)]).toEqual([401, 200]);

    await owner.query(
      `update contractor_links set expires_at = now() - interval '1 minute' where contractor_id = $1`,
      [plant.contractor],
    );
    expect(await status(second.guest)).toBe(401);

    const third = await plant.guest();
    await plant.manager.send(`/api/contractors/${plant.contractor}/link`, undefined, 'DELETE');
    expect(await status(third.guest)).toBe(401);
  });

  test('opens nothing else, and an invented one opens nothing', async () => {
    const plant = await newPlant();
    const { guest, token } = await plant.guest();
    for (const path of ['/api/contractors', '/api/permits', '/api/people', '/api/me']) {
      expect([path, (await guest.send(path)).status]).toEqual([path, 401]);
    }
    const [companyId = '', secret = ''] = token.split('.');
    const { rows } = await owner.query<{ token_hash: string }>(
      'select token_hash from contractor_links where contractor_id = $1',
      [plant.contractor],
    );
    expect(rows[0]?.token_hash).not.toContain(secret);
    for (const bad of ['', 'x', `${randomUUID()}.${secret}`, `${companyId}.${'a'.repeat(43)}`]) {
      guest.headers = { [LINK_HEADER]: bad };
      expect((await guest.send('/api/contractor-access')).status).toBe(401);
    }
  });
});

test('one company cannot reach the contractors of another one', async () => {
  const theirs = await newPlant();
  const theirWorker = await theirs.worker('Ana Uno');
  const theirDocument = await theirs.document('work_risk');
  const ours = await newPlant();
  const ourWorker = await ours.create(`/api/contractors/${ours.contractor}/workers`, {
    idNumber: '199990300',
    name: 'Beto Dos',
    job: 'Pintor',
  });
  const permit = {
    startsOn: today(),
    endsOn: today(),
    areas: 'Taller',
    positionId: ours.position,
    idNumber: '199990300',
  };
  const approval = { expiresOn: nextYear(), personIds: [] };
  const base = `/api/contractors/${theirs.contractor}`;
  const attempts: [string, unknown?, string?][] = [
    [base],
    [base, theirs.input, 'PUT'],
    [`${base}/link`, {}],
    [`${base}/workers`, { idNumber: '199990301', name: 'Intruso', job: 'Otro' }],
    [`${base}/documents?kind=work_risk&expiresOn=${nextYear()}`, pdf],
    [`/api/contractor-documents/${theirDocument}/file`],
    [`/api/contractor-documents/${theirDocument}/approval`, approval],
    [`/api/contractor-documents/${theirDocument}/return`, { reason: 'No es mío' }],
    [`/api/contractor-workers/${theirWorker.id}/permit`, permit, 'PUT'],
    [`/api/contractor-workers/${theirWorker.id}`, undefined, 'DELETE'],
    [
      `/api/people/${theirWorker.personId}/checks`,
      { id: randomUUID(), equipmentIds: [ours.helmet], validUntil: nextYear() },
    ],
  ];
  for (const attempt of attempts) {
    expect([attempt[0], (await ours.manager.send(...attempt)).status]).toEqual([attempt[0], 404]);
  }

  // Mixing something of theirs into something of ours.
  const path = `/api/contractor-workers/${ourWorker}/permit`;
  const mixed = { ...permit, positionId: theirs.position };
  expect((await ours.manager.send(path, mixed, 'PUT')).status).toBe(400);
  // The same cédula in two plants is two people that know nothing of each other.
  const same = { ...permit, idNumber: theirWorker.idNumber };
  expect((await ours.manager.send(path, same, 'PUT')).status).toBe(204);
  expect((await ours.detail()).workers[0]?.personId).not.toBe(theirWorker.personId);

  await ours.manager.send(`${base}/link`, undefined, 'DELETE');
  const list = contractorsSchema.parse(await (await ours.manager.send('/api/contractors')).json());
  expect(list.contractors.map((one) => one.id)).toEqual([ours.contractor]);
  expect((await theirs.detail()).workers).toHaveLength(1);
});
