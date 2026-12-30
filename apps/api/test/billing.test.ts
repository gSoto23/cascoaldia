import { type Agreement, type Billing, billingSchema, monthName } from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { BillingService } from '../src/billing/billing.service.js';
import { createManager } from '../src/db/seed.js';
import { addDays, today } from '../src/today.js';
import { Browser, testEnv } from './browser.js';
import { readMail } from './mailbox.js';
import { newPlant } from './plant.js';

const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
const at = '/api/administration/billing';
const thisMonth = today().slice(0, 7);
const lastMonth = addDays(`${thisMonth}-01`, -1).slice(0, 7);
const dayBefore = addDays(`${lastMonth}-01`, -1);
let app: NestExpressApplication;
let browser: Browser;
let email: string;

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
  email = `${randomUUID()}@radarepp.test`;
  await createManager(drizzle(owner), { name: 'Persona', email, password, administrator: true });
  browser = new Browser(await app.getUrl(), password);
  await browser.signIn(email);
  await browser.enroll();
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

const run = (day?: string) => app.get(BillingService).run(day);
const read = async (): Promise<Billing> =>
  billingSchema.parse(await (await browser.send(at)).json());
const chargesOf = async (companyId: string) =>
  (await read()).charges.filter((charge) => charge.companyId === companyId);
const send = async (path: string, body?: unknown, method?: string) =>
  (await browser.send(`${at}/${path}`, body, method)).status;

const agreement = (change: Partial<Agreement> = {}): Agreement => ({
  prices: {
    currency: 'CRC',
    tiers: [
      { upTo: 2, price: 2_000_000 },
      { upTo: 5, price: 4_500_050 },
    ],
    guard: 1_000_000,
    station: 3_000_000,
  },
  guard: false,
  stations: 0,
  every: 'month',
  startsOn: lastMonth,
  email: `${randomUUID()}@planta-ejemplo.test`,
  ...change,
});

/** A plant with that many people since before last month, and what it pays. */
async function newAccount(people: number, change?: Partial<Agreement>) {
  const plant = await newPlant(app, owner);
  for (let i = 0; i < people; i++) await plant.person(`Persona Inventada ${i}`, 'M');
  await owner.query('update people set created_at = $2 where company_id = $1', [
    plant.id,
    dayBefore,
  ]);
  const input = agreement(change);
  expect(await send(`agreements/${plant.id}`, input, 'PUT')).toBe(204);
  return { ...plant, input };
}

test('a month is charged once, by its tier and with what was added', async () => {
  const small = await newAccount(2);
  const large = await newAccount(3, { guard: true, stations: 2 });
  const beyond = await newAccount(6);
  await run();
  await run();
  expect(await chargesOf(small.id)).toMatchObject([
    {
      month: lastMonth,
      users: { plant: 2, contractors: 0 },
      total: 2_000_000,
      paid: 0,
      dueOn: addDays(today(), 15),
      status: 'open',
    },
  ]);
  expect(await chargesOf(large.id)).toMatchObject([
    {
      lines: [
        { concept: 'users', quantity: 3, amount: 4_500_050 },
        { concept: 'guard', quantity: 1, amount: 1_000_000 },
        { concept: 'station', quantity: 2, amount: 6_000_000 },
      ],
      total: 11_500_050,
    },
  ]);
  expect(await chargesOf(beyond.id)).toMatchObject([{ total: 4_500_050 }]);
});

test('a charge keeps its prices, and the next one takes the new ones', async () => {
  const plant = await newAccount(1);
  await run();
  const prices = { ...plant.input.prices, tiers: [{ upTo: 9, price: 700 }] };
  await send(`agreements/${plant.id}`, { ...plant.input, prices }, 'PUT');
  await run(addDays(`${thisMonth}-01`, 31).slice(0, 7) + '-01');
  expect((await chargesOf(plant.id)).map(({ month, total }) => [month, total])).toEqual([
    [thisMonth, 700],
    [lastMonth, 2_000_000],
  ]);
});

test('a year is charged at once, and not again until the next one', async () => {
  const plant = await newAccount(1, { every: 'year', guard: true });
  await run();
  await run(addDays(`${thisMonth}-01`, 31).slice(0, 7) + '-01');
  expect(await chargesOf(plant.id)).toMatchObject([
    { month: lastMonth, every: 'year', total: 12 * 3_000_000 },
  ]);
  const inOneYear = `${Number(lastMonth.slice(0, 4)) + 1}${lastMonth.slice(4)}`;
  await run(addDays(`${inOneYear}-01`, 31).slice(0, 7) + '-01');
  expect((await chargesOf(plant.id)).map(({ month }) => month)).toEqual([inOneYear, lastMonth]);
});

test('nothing is charged before it starts, for free, turned off or without a price', async () => {
  const later = await newAccount(1, { startsOn: thisMonth });
  const free = await newAccount(1, {
    prices: { currency: 'USD', tiers: [{ upTo: 9, price: 0 }], guard: 0, station: 0 },
  });
  const off = await newAccount(1);
  await owner.query('update companies set active = false where id = $1', [off.id]);
  await run();
  for (const { id } of [later, free, off]) expect(await chargesOf(id)).toEqual([]);
});

test('whoever could enter on any day of the month counts, once', async () => {
  const plant = await newAccount(5);
  const { rows } = await owner.query<{ id: string }>(
    'select id from people where company_id = $1 order by name',
    [plant.id],
  );
  const [left, before, after, contractor, gone] = rows.map(({ id }) => id);
  const set = (id: string | undefined, change: string, ...values: string[]) =>
    owner.query(`update people set ${change} where id = $1`, [id, ...values]);
  await set(left, 'active = false, left_on = $2', `${lastMonth}-01`);
  await set(before, 'active = false, left_on = $2', dayBefore);
  await set(after, 'created_at = $2', `${thisMonth}-01T12:00:00Z`);
  await owner.query(`insert into contractors
    (company_id, id, name, legal_id, contact_name, contact_email, contact_phone)
    values ('${plant.id}', '${plant.id}', 'Taller Inventado', '', '', '', '')`);
  for (const [id, starts, ends] of [
    [contractor, dayBefore, `${lastMonth}-01`],
    // Two permits in the same month are still one person.
    [contractor, `${lastMonth}-10`, `${lastMonth}-12`],
    [gone, addDays(dayBefore, -20), dayBefore],
  ]) {
    await set(id, `kind = 'contractor'`);
    await owner.query(
      `insert into contractor_workers
         (company_id, contractor_id, name, job, person_id, starts_on, ends_on)
       values ($1, $1, 'Persona Inventada', 'Soldadura', $2, $3, $4)`,
      [plant.id, id, starts, ends],
    );
  }
  await run();
  expect(await chargesOf(plant.id)).toMatchObject([{ users: { plant: 1, contractors: 1 } }]);
});

test('whoever leaves today still counts this month', async () => {
  const plant = await newAccount(1);
  const id = await plant.person('Ana Mora', 'M');
  const users = async () => (await read()).accounts.find((one) => one.id === plant.id)?.users;
  expect(await users()).toEqual({ plant: 2, contractors: 0 });
  expect((await plant.browser.send(`/api/people/${id}/leave`, {})).status).toBe(204);
  expect(await users()).toEqual({ plant: 2, contractors: 0 });
});

test('payments add up to the total and never to more, and a mistake can be removed', async () => {
  const plant = await newAccount(1);
  await run();
  const one = async () => {
    const [charge] = await chargesOf(plant.id);
    if (!charge) throw new Error('There is no charge');
    return charge;
  };
  const { id } = await one();
  const pay = (amount: number, paidOn = today()) =>
    send(`charges/${id}/payments`, { amount, paidOn, method: 'sinpe' });
  expect(await pay(500_000)).toBe(204);
  expect(await one()).toMatchObject({ paid: 500_000, status: 'open' });
  expect(await pay(1_500_001)).toBe(400);
  expect(await pay(1, addDays(today(), 1))).toBe(400);
  expect(await send(`charges/${id}/cancel`, {})).toBe(400);
  expect(await pay(1_500_000)).toBe(204);
  expect(await one()).toMatchObject({ paid: 2_000_000, status: 'paid' });
  for (const payment of (await one()).payments) {
    expect(await send(`payments/${payment.id}`, undefined, 'DELETE')).toBe(204);
  }
  expect(await send(`charges/${id}`, { invoice: 'F-0001' }, 'PUT')).toBe(204);
  expect(await send(`charges/${id}/cancel`, {})).toBe(204);
  expect(await one()).toMatchObject({ paid: 0, status: 'void', invoice: 'F-0001' });
  expect(await pay(500_000)).toBe(404);
  await run();
  expect(await chargesOf(plant.id)).toHaveLength(1);
});

test('the account hears once before it is due and once after, until it pays', async () => {
  const plant = await newAccount(1);
  await run();
  // Going forward in time also charges this month.
  const mails = async () =>
    (await readMail(inject('mailUrl'), plant.input.email)).filter((one) =>
      one.includes(monthName(lastMonth)),
    );
  expect(await mails()).toHaveLength(0);
  const due = addDays(today(), 15);
  await run(addDays(due, -7));
  await run(due);
  expect(await mails()).toHaveLength(1);
  await run(addDays(due, 1));
  await run(addDays(due, 2));
  const all = await mails();
  expect(all).toHaveLength(2);
  expect(all.join()).toContain('Monto pendiente');
  expect((await readMail(inject('mailUrl'), email)).join()).toContain('Monto pendiente');

  const paid = await newAccount(1);
  await run();
  const [charge] = await chargesOf(paid.id);
  const payment = { amount: 2_000_000, paidOn: today(), method: 'transfer' };
  await send(`charges/${charge?.id ?? ''}/payments`, payment);
  await run(addDays(due, 1));
  expect(await readMail(inject('mailUrl'), paid.input.email)).toHaveLength(0);
});

test('without an address of its own, the managers of safety hear it', async () => {
  const plant = await newAccount(1, { email: '' });
  await run();
  await run(addDays(today(), 10));
  expect(await readMail(inject('mailUrl'), plant.email)).toHaveLength(1);
});

test('prices are checked, and only who runs the platform sees or changes them', async () => {
  const plant = await newAccount(1);
  const { settings } = await read();
  const bad = [
    { upTo: 50, price: 1 },
    { upTo: 50, price: 2 },
  ];
  for (const tiers of [[], bad, [{ upTo: 50, price: -1 }], [{ upTo: 50, price: 1.5 }]]) {
    const input = { ...settings, prices: { ...settings.prices, tiers } };
    expect(await send('settings', input, 'PUT')).toBe(400);
  }
  expect(await send('settings', settings, 'PUT')).toBe(204);
  expect(await send(`agreements/${randomUUID()}`, plant.input, 'PUT')).toBe(404);

  const stranger = new Browser(await app.getUrl(), password);
  const id = randomUUID();
  for (const [path, body, method] of [
    ['', undefined, 'GET'],
    ['/settings', settings, 'PUT'],
    [`/agreements/${plant.id}`, plant.input, 'PUT'],
    [`/charges/${id}`, { invoice: '1' }, 'PUT'],
    [`/charges/${id}/cancel`, {}, 'POST'],
    [`/charges/${id}/payments`, { amount: 1, paidOn: today(), method: 'cash' }, 'POST'],
    [`/payments/${id}`, undefined, 'DELETE'],
  ] as const) {
    expect((await plant.browser.send(at + path, body, method)).status).toBe(403);
    expect((await stranger.send(at + path, body, method)).status).toBe(401);
  }
});
