import type { Agreement, BillLine, Prices } from '@radarepp/schema';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { companies } from '../access/schema.js';
import { createdAt, id, time } from '../db/columns.js';

/**
 * What the accounts pay. It is of the platform and not of the companies, so it lives in its own
 * schema: only the `radarepp_admin` role reads it, and `radarepp_app` has no access.
 */
export const billingSchema = pgSchema('billing');

const companyId = () => uuid('company_id').references(() => companies.id, { onDelete: 'cascade' });
const amount = (name?: string) =>
  name ? bigint(name, { mode: 'number' }) : bigint({ mode: 'number' });

/** One row. */
export const settings = billingSchema.table(
  'settings',
  {
    id: boolean().primaryKey().default(true),
    prices: jsonb().$type<Prices>().notNull(),
    dueDays: integer('due_days').notNull(),
    noticeDays: integer('notice_days').notNull(),
  },
  (t) => [check('only_one', sql`${t.id}`)],
);

export const agreements = billingSchema.table('agreements', {
  companyId: companyId().primaryKey(),
  /** Of this account. Changing the suggested ones changes nothing here. */
  prices: jsonb().$type<Agreement['prices']>().notNull(),
  guard: boolean().notNull(),
  stations: integer().notNull(),
  every: text({ enum: ['month', 'year'] }).notNull(),
  startsOn: text('starts_on').notNull(),
  email: text().notNull(),
});

/** One month or one year of one account, with the prices of that day. */
export const charges = billingSchema.table(
  'charges',
  {
    id: id(),
    companyId: companyId().notNull(),
    month: text().notNull(),
    every: text({ enum: ['month', 'year'] }).notNull(),
    plant: integer().notNull(),
    contractors: integer().notNull(),
    currency: text({ enum: ['CRC', 'USD'] }).notNull(),
    lines: jsonb().$type<BillLine[]>().notNull(),
    total: amount().notNull(),
    dueOn: date('due_on').notNull(),
    invoice: text().notNull().default(''),
    voidedAt: time('voided_at'),
    /** Each notice goes out once. */
    remindedAt: time('reminded_at'),
    overdueNoticeAt: time('overdue_notice_at'),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.companyId, t.month)],
);

export const payments = billingSchema.table(
  'payments',
  {
    id: id(),
    chargeId: uuid('charge_id')
      .notNull()
      .references(() => charges.id, { onDelete: 'cascade' }),
    amount: amount().notNull(),
    paidOn: date('paid_on').notNull(),
    method: text({ enum: ['transfer', 'sinpe', 'card', 'cash', 'other'] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.chargeId), check('something_was_paid', sql`${t.amount} > 0`)],
);
