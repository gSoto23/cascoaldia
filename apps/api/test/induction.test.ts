import {
  attemptDetailSchema,
  type CourseContent,
  coursesSchema,
  examResultSchema,
  LINK_HEADER,
  linkSchema,
  personDetailSchema,
  workerAccessSchema,
} from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { createManager } from '../src/db/seed.js';
import { exampleCourse } from '../src/db/seed-course.js';
import { grade } from '../src/induction/exam.js';
import { addDays, today } from '../src/today.js';
import { Browser, testEnv } from './browser.js';

const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

const right = exampleCourse.questions.map((question) => question.answer);
const wrong = right.map((answer) => (answer === 0 ? 1 : 0));

/** A plant with one position and one person, and the example course unless it says otherwise. */
async function newPlant({ course = true } = {}) {
  const companyId = randomUUID();
  const email = `${companyId}@planta-ejemplo.test`;
  await owner.query('insert into companies (id, name) values ($1, $2)', [companyId, 'Planta']);
  await createManager(drizzle(owner), { name: 'Karla Méndez', email, password, companyId });
  const manager = new Browser(await app.getUrl(), password);
  await manager.signIn(email);

  const create = async (path: string, body: unknown) => {
    const response = await manager.send(path, body);
    expect([path, response.status]).toEqual([path, 201]);
    return ((await response.json()) as { id: string }).id;
  };
  const position = await create('/api/positions', { name: 'Bodega', equipmentIds: [] });
  let number = 199_990_000;
  const addPerson = (name: string) =>
    create('/api/people', {
      idNumber: String(++number),
      name: `Persona ${name}`,
      positionId: position,
      size: 'M',
    });
  const person = await addPerson('uno');
  const publish = async (content: CourseContent, replaces: number, audience = 'plant') =>
    (await manager.send(`/api/courses/${audience}`, { replaces, content }, 'PUT')).status;
  if (course) expect(await publish(exampleCourse, 0)).toBe(204);

  return {
    companyId,
    manager,
    position,
    person,
    create,
    addPerson,
    publish,
    courses: async () =>
      coursesSchema.parse(await (await manager.send('/api/courses')).json()).courses,
    detail: async (id = person) =>
      personDetailSchema.parse(await (await manager.send(`/api/people/${id}`)).json()),
    /** The person, with the link the manager sent. */
    worker: async (id = person) => {
      const response = await manager.send(`/api/people/${id}/induction-link`, {});
      const { token } = linkSchema.parse(await response.json());
      const worker = new Browser(await app.getUrl(), '');
      worker.headers = { [LINK_HEADER]: token };
      const access = async () =>
        workerAccessSchema.parse(await (await worker.send('/api/worker-access')).json());
      const answer = async (answers: number[], change: object = {}) => {
        const versionId = (await access()).course?.versionId;
        return worker.send('/api/worker-access/exams', {
          id: randomUUID(),
          versionId,
          answers,
          ...change,
        });
      };
      return {
        worker,
        token,
        access,
        answer,
        result: async (answers: number[]) =>
          examResultSchema.parse(await (await answer(answers)).json()),
      };
    },
  };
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

describe('grading', () => {
  test('passes with the right answers the course asks for, and not with one less', () => {
    const day = '2026-01-31';
    const [first = 0, second = 0, ...rest] = wrong;
    expect(grade(exampleCourse, right, day)).toEqual({
      correct: 4,
      total: 4,
      expiresOn: '2027-01-31',
      missed: [],
    });
    expect(grade(exampleCourse, [first, ...right.slice(1)], day)).toMatchObject({
      correct: 3,
      expiresOn: '2027-01-31',
      missed: [0],
    });
    expect(grade(exampleCourse, [first, second, ...right.slice(2)], day)).toMatchObject({
      correct: 2,
      expiresOn: null,
      missed: [0, 1],
    });
    expect(rest).toHaveLength(2);
  });
});

describe('course', () => {
  test('each change is another version, and saving the same adds none', async () => {
    const { publish, courses } = await newPlant();
    expect(await publish(exampleCourse, 1)).toBe(204);
    expect((await courses()).map((course) => course.number)).toEqual([1]);
    expect(await publish({ ...exampleCourse, validDays: 180 }, 1)).toBe(204);
    expect(await courses()).toMatchObject([
      { audience: 'plant', number: 2, publishedBy: 'Karla Méndez', content: { validDays: 180 } },
    ]);
  });

  test('two people editing at once do not erase each other', async () => {
    const { publish, courses } = await newPlant();
    const change = (validDays: number) => publish({ ...exampleCourse, validDays }, 1);
    const statuses = await Promise.all([change(100), change(200)]);
    expect(statuses.sort()).toEqual([204, 409]);
    expect(await change(300)).toBe(409);
    expect((await courses())[0]?.number).toBe(2);
  });

  test('refuses an exam nobody could pass', async () => {
    const { publish } = await newPlant({ course: false });
    const [question] = exampleCourse.questions;
    if (!question) throw new Error('The example has questions');
    for (const content of [
      { ...exampleCourse, minCorrect: 5 },
      { ...exampleCourse, questions: [] },
      { ...exampleCourse, lessons: [] },
      { ...exampleCourse, minCorrect: 1, questions: [{ ...question, answer: 3 }] },
      { ...exampleCourse, minCorrect: 1, questions: [{ ...question, options: ['Sí', 'Sí'] }] },
    ]) {
      expect(await publish(content, 0)).toBe(400);
    }
    expect(await publish(exampleCourse, 0, 'visitors')).toBe(400);
  });

  test('contractors take the course of the plant until they have their own', async () => {
    const { manager, create, position, publish, worker } = await newPlant();
    const contractor = await create('/api/contractors', {
      name: 'Taller Inventado',
      legalId: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      requirements: [],
    });
    const id = await create(`/api/contractors/${contractor}/workers`, {
      idNumber: '199990100',
      name: 'Ana Inventada',
      job: 'Soldadura',
    });
    const permit = { startsOn: today(), endsOn: today(), areas: 'Taller', positionId: position };
    await manager.send(
      `/api/contractor-workers/${id}/permit`,
      { ...permit, idNumber: '199990100' },
      'PUT',
    );
    const detail = (await (await manager.send(`/api/contractors/${contractor}`)).json()) as {
      workers: { personId: string }[];
    };
    const personId = detail.workers[0]?.personId ?? '';
    const { access } = await worker(personId);
    expect((await access()).course?.lessons).toHaveLength(4);
    const own = { ...exampleCourse, lessons: exampleCourse.lessons.slice(0, 1) };
    expect(await publish(own, 0, 'contractor')).toBe(204);
    expect((await access()).course?.lessons).toHaveLength(1);
    expect((await (await worker()).access()).course?.lessons).toHaveLength(4);
  });
});

describe('personal link', () => {
  test('shows only that person, and never the right answers', async () => {
    const { worker } = await newPlant();
    const { access, worker: phone } = await worker();
    expect(await access()).toMatchObject({
      plant: 'Planta',
      name: 'Persona uno',
      position: 'Bodega',
      expiresOn: null,
    });
    const text = await (await phone.send('/api/worker-access')).text();
    expect(text).not.toContain('"answer"');
    expect(text).not.toContain('idNumber');
    for (const path of ['/api/people', '/api/courses', '/api/contractor-access']) {
      expect([path, (await phone.send(path)).status]).toEqual([path, 401]);
    }
  });

  test('stops working when it expires, is replaced, is turned off or the person leaves', async () => {
    const { companyId, manager, person, addPerson, worker } = await newPlant();
    const status = async ({ worker: phone }: Awaited<ReturnType<typeof worker>>) =>
      (await phone.send('/api/worker-access')).status;

    const first = await worker();
    const second = await worker();
    expect([await status(first), await status(second)]).toEqual([401, 200]);
    await manager.send(`/api/people/${person}/induction-link`, undefined, 'DELETE');
    expect(await status(second)).toBe(401);

    const third = await worker();
    await owner.query(
      `update induction_links set expires_at = now() - interval '1 minute' where company_id = $1`,
      [companyId],
    );
    expect(await status(third)).toBe(401);

    const other = await addPerson('dos');
    const leaving = await worker(other);
    await manager.send(`/api/people/${other}/leave`, {});
    expect(await status(leaving)).toBe(401);
  });

  test('the database never holds the secret, and another company cannot use it', async () => {
    const [one, two] = await Promise.all([newPlant(), newPlant()]);
    const { token, worker: phone } = await one.worker();
    const secret = token.split('.')[1] ?? '';
    const { rows } = await owner.query('select * from induction_links');
    expect(JSON.stringify(rows)).not.toContain(secret);
    phone.headers = { [LINK_HEADER]: `${two.companyId}.${secret}` };
    expect((await phone.send('/api/worker-access')).status).toBe(401);
    // Nor can its manager send a link to someone of the other plant.
    const path = `/api/people/${one.person}/induction-link`;
    expect((await two.manager.send(path, {})).status).toBe(404);
  });
});

describe('exam', () => {
  test('failing leaves a record and says what to review; passing lasts what the course says', async () => {
    const { worker, detail } = await newPlant();
    const { result, access } = await worker();
    expect(await result(wrong)).toEqual({
      correct: 0,
      total: 4,
      expiresOn: null,
      missed: [0, 1, 2, 3],
    });
    expect((await detail()).person.inductionExpiresOn).toBeNull();

    const nextYear = addDays(today(), 365);
    expect(await result(right)).toMatchObject({ correct: 4, expiresOn: nextYear });
    expect((await access()).expiresOn).toBe(nextYear);
    const { person, inductions } = await detail();
    expect(person.inductionExpiresOn).toBe(nextYear);
    expect(inductions.map(({ correct, version }) => [correct, version])).toEqual([
      [4, 1],
      [0, 1],
    ]);
  });

  test('sending the same exam twice saves it once, and nobody can take over its id', async () => {
    const { worker, detail, addPerson } = await newPlant();
    const { answer } = await worker();
    const id = randomUUID();
    const first = await (await answer(right, { id })).json();
    // The answers of the first time are the ones that stay.
    expect(await (await answer(wrong, { id })).json()).toEqual(first);
    expect((await detail()).inductions).toHaveLength(1);
    const other = await worker(await addPerson('dos'));
    expect((await other.answer(right, { id })).status).toBe(400);
  });

  test('keeps the exact version that was answered, and it stays valid', async () => {
    const { worker, publish, detail, manager } = await newPlant();
    const { answer, access } = await worker();
    const versionId = (await access()).course?.versionId;
    const [question, ...others] = exampleCourse.questions;
    if (!question) throw new Error('The example has questions');
    const changed = { ...question, text: '¿Otra pregunta?' };
    await publish({ ...exampleCourse, questions: [changed, ...others], validDays: 30 }, 1);
    // They had it open before the change.
    expect((await answer(right, { versionId })).status).toBe(200);
    const [attempt] = (await detail()).inductions;
    expect(attempt).toMatchObject({ version: 1, expiresOn: addDays(today(), 365) });
    const seen = attemptDetailSchema.parse(
      await (await manager.send(`/api/induction-attempts/${attempt?.id ?? ''}`)).json(),
    );
    expect(seen.person.name).toBe('Persona uno');
    expect(seen.questions[0]).toEqual({ ...question, chosen: question.answer });
  });

  test('refuses answers that do not fit, and versions of another plant', async () => {
    const [one, two] = await Promise.all([newPlant(), newPlant()]);
    const { answer } = await one.worker();
    expect((await answer(right.slice(1))).status).toBe(400);
    expect((await answer([])).status).toBe(400);
    const versionId = (await (await two.worker()).access()).course?.versionId;
    expect((await answer(right, { versionId })).status).toBe(400);
  });

  test('trying again and again is cut off', async () => {
    const { worker } = await newPlant();
    const { answer } = await worker();
    for (let i = 0; i < 10; i++) expect((await answer(wrong)).status).toBe(200);
    expect((await answer(right)).status).toBe(409);
  });

  test('a correction stops it from counting and keeps the original', async () => {
    const [one, two] = await Promise.all([newPlant(), newPlant()]);
    await (await one.worker()).result(right);
    const id = (await one.detail()).inductions[0]?.id ?? '';
    const path = `/api/induction-attempts/${id}/correction`;
    const reason = { reason: 'La hizo otra persona' };
    expect((await two.manager.send(path, reason)).status).toBe(404);
    expect((await one.manager.send(path, reason)).status).toBe(204);
    const { person, inductions } = await one.detail();
    expect(person.inductionExpiresOn).toBeNull();
    expect(inductions).toMatchObject([
      { correct: 4, correction: { reason: 'La hizo otra persona', correctedBy: 'Karla Méndez' } },
    ]);
  });
});
