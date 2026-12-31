import type { AccidentInput, AccidentStudy, Injury } from '@radarepp/schema';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt } from '../db/columns.js';
import { people } from '../people/schema.js';

/** What happened, who was hurt, what was done about it and why it happened. */
export const accidents = pgTable(
  'accidents',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    occurredOn: date('occurred_on').notNull(),
    occurredAt: text('occurred_at').notNull(),
    shift: text().notNull(),
    place: text().$type<AccidentInput['place']>().notNull(),
    where: text('where_exactly').notNull(),
    route: text().notNull(),
    activity: text().notNull(),
    story: text().notNull(),
    equipment: text().$type<AccidentInput['equipment']>().notNull(),
    witnesses: jsonb().$type<AccidentInput['witnesses']>().notNull(),
    /** Null when nobody was hurt, and so is all that follows until the insurer. */
    personId: uuid('person_id'),
    form: text().$type<Injury['form']>(),
    agent: text().$type<Injury['agent']>(),
    trauma: text().$type<Injury['trauma']>(),
    bodyParts: jsonb('body_parts').$type<Injury['bodyParts']>(),
    injuryDetail: text('injury_detail'),
    firstAid: text('first_aid'),
    fatal: boolean().notNull(),
    stoppedOn: date('stopped_on'),
    returnedOn: date('returned_on'),
    reportedOn: date('reported_on'),
    caseNumber: text('case_number').notNull().default(''),
    study: jsonb().$type<AccidentStudy>(),
    registeredBy: text('registered_by').notNull(),
    voidedBy: text('voided_by'),
    voidReason: text('void_reason'),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.companyId, t.occurredOn),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
    check(
      'an_injury_is_complete',
      sql`num_nulls(${t.personId}, ${t.form}, ${t.agent}, ${t.trauma}, ${t.bodyParts}, ${t.injuryDetail}, ${t.firstAid}) in (0, 7)`,
    ),
  ],
).enableRLS();

/** One row for each account. */
export const accidentSettings = pgTable('accident_settings', {
  companyId: companyId().primaryKey(),
  countingFrom: date('counting_from'),
  policy: text().notNull(),
  workplace: text().notNull(),
  email: text().notNull(),
  phone: text().notNull(),
  representative: text().notNull(),
}).enableRLS();
