import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  courseContentSchema,
  coursesSchema,
  examResultSchema,
  librarySchema,
  linkSchema,
  LINK_HEADER,
  personDetailSchema,
  phoneTokenSchema,
  profileSchema,
  TERMS_VERSION,
} from '@radarepp/schema';
import { strFromU8, unzipSync } from 'fflate';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { exampleCourse } from '../src/db/seed-course.js';
import { library } from '../src/induction/library.js';
import { Browser, testEnv } from './browser.js';
import { newPlant } from './plant.js';

const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

const right = exampleCourse.questions.map((question) => question.answer);
const wrong = right.map((answer) => (answer === 0 ? 1 : 0));

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

/** A plant with Ana, and a course that nobody was given yet. */
async function start() {
  const plant = await newPlant(app, owner);
  const { browser } = plant;
  const ana = await plant.person('Ana Mora', 'M');
  const input = { name: 'Montacargas', required: true, positionIds: [] as string[] };
  const add = async (change: object = {}) => {
    const response = await browser.send('/api/courses', { ...input, ...change });
    expect(response.status).toBe(201);
    return ((await response.json()) as { id: string }).id;
  };
  const course = await add();
  const publish = async (key: string, replaces = 0, content = exampleCourse) =>
    (await browser.send(`/api/courses/${key}`, { replaces, content }, 'PUT')).status;
  const change = async (details: object, id = course) =>
    (await browser.send(`/api/courses/${id}/details`, { ...input, ...details }, 'PUT')).status;
  const give = async (method: 'PUT' | 'DELETE', id = course, person = ana) =>
    (await browser.send(`/api/people/${person}/courses/${id}`, undefined, method)).status;
  const detail = async (id = ana) =>
    personDetailSchema.parse(await (await browser.send(`/api/people/${id}`)).json());
  /** `Montacargas: missing` for each course they have to take. */
  const assigned = async (id = ana) =>
    (await detail(id)).person.courses.map((one) => `${one.name}: ${one.expiresOn ?? 'missing'}`);
  const enter = async (id = ana) => {
    const link = await browser.send(`/api/people/${id}/induction-link`, {});
    const worker = new Browser(await app.getUrl(), '', browser.slug);
    worker.headers = { [LINK_HEADER]: linkSchema.parse(await link.json()).token };
    const pin = await worker.send('/api/worker-access/pin', { pin: '2580' });
    worker.headers = { [LINK_HEADER]: phoneTokenSchema.parse(await pin.json()).token };
    await worker.send('/api/profile/terms', { version: TERMS_VERSION });
    const own = async () =>
      profileSchema.parse(await (await worker.send('/api/profile')).json()).own;
    const answer = (versionId: string, answers: number[]) =>
      worker.send('/api/profile/exams', { id: randomUUID(), versionId, answers });
    return { own, answer };
  };
  return { ...plant, ana, course, add, publish, change, give, detail, assigned, enter };
}

test('a course is asked for once it is published, by position or to one person', async () => {
  const plant = await start();
  const { position, publish, change, give, assigned, detail } = plant;
  const luis = await plant.person('Luis Vega', 'M');
  expect(await change({ positionIds: [position] })).toBe(204);
  expect(await assigned()).toEqual([]);
  expect(await publish(plant.course)).toBe(204);
  expect([await assigned(), await assigned(luis)]).toEqual([
    ['Montacargas: missing'],
    ['Montacargas: missing'],
  ]);
  expect((await detail()).person.courses[0]?.own).toBe(false);

  // The same choice, made in the position.
  const choose = async (courseIds: string[], id = position) =>
    (await plant.browser.send(`/api/positions/${id}/courses`, { courseIds }, 'PUT')).status;
  expect(await choose([])).toBe(204);
  expect(await assigned()).toEqual([]);
  expect(await choose([plant.course])).toBe(204);
  expect(await assigned()).toEqual(['Montacargas: missing']);
  expect([await choose([randomUUID()]), await choose([plant.course], randomUUID())]).toEqual([
    400, 400,
  ]);

  expect(await change({ positionIds: [] })).toBe(204);
  expect(await assigned()).toEqual([]);
  expect(await give('PUT')).toBe(204);
  expect(await give('PUT')).toBe(204);
  expect((await detail()).person.courses).toMatchObject([{ own: true, required: true }]);
  expect(await assigned(luis)).toEqual([]);
  expect(await give('DELETE')).toBe(204);
  expect(await assigned()).toEqual([]);
  expect([await give('PUT', randomUUID()), await publish(randomUUID())]).toEqual([400, 404]);
});

test('passing it does not count as the induction, nor the other way around', async () => {
  const plant = await start();
  const { course, publish, give, enter, assigned, detail } = plant;
  await publish('plant');
  await publish(course);
  const { own, answer } = await enter();
  expect((await own())?.courses).toEqual([]);
  const { courses } = coursesSchema.parse(await (await plant.browser.send('/api/courses')).json());
  expect(courses.map((one) => one.audience)).toEqual(['plant']);

  await give('PUT');
  const [mine] = (await own())?.courses ?? [];
  expect(mine).toMatchObject({ name: 'Montacargas', required: true, expiresOn: null });
  // The right answers never leave.
  expect(JSON.stringify(mine)).not.toContain('answer');
  const versionId = mine?.material.versionId ?? '';

  const failed = examResultSchema.parse(await (await answer(versionId, wrong)).json());
  expect(failed.expiresOn).toBeNull();
  expect(await assigned()).toEqual(['Montacargas: missing']);
  const passed = examResultSchema.parse(await (await answer(versionId, right)).json());
  expect(passed.expiresOn).not.toBeNull();
  expect(await assigned()).toEqual([`Montacargas: ${passed.expiresOn ?? ''}`]);
  const { person, exams } = await detail();
  expect(person.inductionExpiresOn).toBeNull();
  expect(exams.map((one) => one.course?.name)).toEqual(['Montacargas', 'Montacargas']);

  const induction = (await own())?.course?.versionId ?? '';
  expect((await answer(induction, right)).status).toBe(200);
  expect((await detail()).person.inductionExpiresOn).not.toBeNull();

  // Without the course, its exam is not theirs to take. What was answered stays.
  await give('DELETE');
  expect((await answer(versionId, right)).status).toBe(400);
  expect((await detail()).exams).toHaveLength(3);
});

test('the tries of a day are counted for each course', async () => {
  const { course, publish, give, enter } = await start();
  await publish('plant');
  await publish(course);
  await give('PUT');
  const { own, answer } = await enter();
  const mine = await own();
  const versionId = mine?.courses[0]?.material.versionId ?? '';
  for (let i = 0; i < 10; i++) expect((await answer(versionId, wrong)).status).toBe(200);
  expect((await answer(versionId, right)).status).toBe(409);
  expect((await answer(mine?.course?.versionId ?? '', right)).status).toBe(200);
});

test('a removed course is no longer asked for, and its name can be used again', async () => {
  const { browser, course, publish, give, assigned, add, change } = await start();
  await publish(course);
  await give('PUT');
  expect(
    (await browser.send('/api/courses', { name: 'Montacargas', required: false, positionIds: [] }))
      .status,
  ).toBe(409);
  const remove = async () =>
    (await browser.send(`/api/courses/${course}`, undefined, 'DELETE')).status;
  expect(await remove()).toBe(204);
  expect(await remove()).toBe(404);
  expect(await assigned()).toEqual([]);
  expect(await publish(course, 1)).toBe(404);
  expect(await change({})).toBe(404);
  await add();
});

test('nobody reaches the courses, positions or people of another company', async () => {
  const [one, other] = [await start(), await start()];
  expect(await one.change({}, other.course)).toBe(404);
  expect(await one.change({ positionIds: [other.position] })).toBe(400);
  expect(await one.publish(other.course)).toBe(404);
  expect(await one.give('PUT', other.course)).toBe(400);
  expect(await one.give('PUT', one.course, other.ana)).toBe(404);
  expect(await one.browser.send(`/api/courses/${other.course}`, undefined, 'DELETE')).toMatchObject(
    { status: 404 },
  );
});

test('the history tells the courses, and why someone does not pass', async () => {
  const { ana, course, publish, give, change, browser } = await start();
  await publish(course);
  await give('PUT');
  const history = async () => {
    const response = await browser.send(`/api/reports/people/${ana}/xlsx`);
    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    return Object.values(files)
      .map((file) => strFromU8(file))
      .join(' ');
  };
  const before = await history();
  expect(before).toContain('Cursos asignados');
  expect(before).toContain('Le falta el curso: montacargas.');
  await change({ required: false });
  expect(await history()).not.toContain('Le falta el curso');
});

test('a lesson can show a situation, and equipment cannot', async () => {
  const { browser, course, publish } = await start();
  const lessons = exampleCourse.lessons.map((lesson) => ({
    ...lesson,
    picture: 'forklift-turn' as const,
  }));
  expect(await publish(course, 0, { ...exampleCourse, lessons })).toBe(204);
  const found = coursesSchema.parse(await (await browser.send('/api/courses')).json()).extra[0];
  expect(found?.published?.content.lessons[0]?.picture).toBe('forklift-turn');

  const equipment = { name: 'Montacargas', picture: 'helmet', lifeDays: 1, sized: false };
  const add = async (picture: string) => {
    const input = { ...equipment, picture, doTip: '', dontTip: '' };
    return (await browser.send('/api/equipment', input)).status;
  };
  expect([await add('helmet'), await add('forklift-turn')]).toEqual([201, 400]);
});

test.each(library)('$name can be learned and passed', ({ content }) => {
  expect(courseContentSchema.parse(content)).toEqual(content);
  for (const { activity } of content.lessons) {
    if (activity?.kind === 'choose') {
      expect(activity.options.filter(({ right }) => right)).toHaveLength(1);
    }
    if (activity?.kind === 'sort') {
      // Every group is used, and none is missing.
      const used = new Set(activity.items.map(({ group }) => group));
      expect([...used].sort()).toEqual(activity.groups.map((_, i) => i));
    }
  }
  // Always choosing the same place does not pass.
  for (const place of [0, 1, 2]) {
    const right = content.questions.filter(({ answer }) => answer === place);
    expect(right.length).toBeLessThan(content.minCorrect);
  }
});

test('a course of the library arrives finished, and the plant only chooses who takes it', async () => {
  const plant = await start();
  const { browser, assigned, detail, enter, position } = plant;
  const { courses } = librarySchema.parse(await (await browser.send('/api/library')).json());
  const [ready] = courses;
  if (!ready) throw new Error('The library is empty');
  const assign = async (change: object = {}, key = ready.key) => {
    const input = { required: true, everyone: true, positionIds: [], ...change };
    return (await browser.send(`/api/library/${key}`, input, 'PUT')).status;
  };
  const mine = async () =>
    coursesSchema
      .parse(await (await browser.send('/api/courses')).json())
      .extra.filter((one) => one.library === ready.key);

  expect(await assign()).toBe(204);
  expect(await assigned()).toEqual([`${ready.name}: missing`]);
  const [course] = await mine();
  expect(course).toMatchObject({ everyone: true, required: true, published: { number: 1 } });
  expect(course?.published?.content).toEqual(ready.content);

  // Nobody writes in it, and choosing again does not make another version.
  const id = course?.id ?? '';
  expect([await plant.publish(id, 1), await plant.change({ name: 'Otro' }, id)]).toEqual([
    404, 404,
  ]);
  expect(await assign({ everyone: false })).toBe(204);
  expect(await assigned()).toEqual([]);
  expect(await assign({ everyone: false, positionIds: [position] })).toBe(204);
  expect(await assigned()).toEqual([`${ready.name}: missing`]);
  expect(await mine()).toMatchObject([{ id, published: { number: 1 } }]);

  // Failing asks for the exam again, and passing gives the date.
  const { own, answer } = await enter();
  const versionId = (await own())?.courses[0]?.material.versionId ?? '';
  const good = ready.content.questions.map((question) => question.answer);
  const bad = good.map((one) => (one === 0 ? 1 : 0));
  const result = async (answers: number[]) =>
    examResultSchema.parse(await (await answer(versionId, answers)).json()).expiresOn;
  expect(await result(bad)).toBeNull();
  expect(await assigned()).toEqual([`${ready.name}: missing`]);
  const until = await result(good);
  expect(await assigned()).toEqual([`${ready.name}: ${until ?? ''}`]);

  // Taking it out and choosing it again keeps what was passed.
  expect((await browser.send(`/api/courses/${id}`, undefined, 'DELETE')).status).toBe(204);
  expect((await detail()).person.courses).toEqual([]);
  expect(await assign()).toBe(204);
  expect(await assigned()).toEqual([`${ready.name}: ${until ?? ''}`]);
  expect(await assign({}, 'other')).toBe(404);
});

test('the library keeps each plant apart', async () => {
  const [one, other] = [await start(), await start()];
  const assign = (positionIds: string[]) =>
    one.browser.send(
      '/api/library/forklifts',
      { required: false, everyone: false, positionIds },
      'PUT',
    );
  expect((await assign([other.position])).status).toBe(400);
  expect((await assign([one.position])).status).toBe(204);
  expect(await one.assigned()).toHaveLength(1);
  expect(await other.assigned()).toEqual([]);
});

test('a course of the plant can also be for everyone', async () => {
  const plant = await start();
  await plant.publish(plant.course);
  expect(await plant.change({ everyone: true, positionIds: [plant.position] })).toBe(204);
  expect(await plant.assigned()).toEqual(['Montacargas: missing']);
  const { extra } = coursesSchema.parse(await (await plant.browser.send('/api/courses')).json());
  expect(extra[0]).toMatchObject({ library: null, everyone: true, positionIds: [] });
});
