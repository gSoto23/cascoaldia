import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id, time } from '../db/columns.js';
import { people } from '../people/schema.js';

export const workerPins = pgTable(
  'worker_pins',
  {
    personId: uuid('person_id').primaryKey(),
    companyId: companyId(),
    /** Made with a secret of the server: four digits alone would be easy to try. */
    pinHash: text('pin_hash').notNull(),
    /** Wrong tries in a row. */
    failures: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** The phones that remember someone, so the PIN is not asked every time. */
export const workerPhones = pgTable(
  'worker_phones',
  {
    id: id(),
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: time('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Proof of what each person accepted, and when. Never changed. */
export const workerTerms = pgTable(
  'worker_terms',
  {
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    version: text().notNull(),
    acceptedAt: time('accepted_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.personId, t.version] }),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Who lets the station compare their face, and since when. Withdrawing it keeps the proof. */
export const facePermissions = pgTable(
  'face_permissions',
  {
    id: id(),
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    version: text().notNull(),
    acceptedAt: time('accepted_at').notNull().defaultNow(),
    withdrawnAt: time('withdrawn_at'),
  },
  (t) => [
    uniqueIndex('face_permissions_current')
      .on(t.companyId, t.personId)
      .where(sql`${t.withdrawnAt} is null`),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** From the poster, by someone who has no PIN. Erased when it is used or gets old. */
export const joinRequests = pgTable(
  'join_requests',
  {
    id: id(),
    companyId: companyId(),
    /** As they wrote it: nobody checked it yet. */
    name: text().notNull(),
    idNumber: text('id_number').notNull(),
    code: text().notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    state: text({ enum: ['waiting', 'approved', 'refused'] })
      .notNull()
      .default('waiting'),
    /** Who the manager said it was. */
    personId: uuid('person_id'),
    createdAt: createdAt(),
  },
  (t) => [
    check('approved_is_someone', sql`(${t.state} = 'approved') = (${t.personId} is not null)`),
    index().on(t.companyId, t.createdAt),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
