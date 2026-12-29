import type { CourseContent } from '@radarepp/schema';
import {
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id, time } from '../db/columns.js';
import { people } from '../people/schema.js';

/** Every published version of a course, whole. The app can add them, never change or delete them. */
export const courseVersions = pgTable(
  'course_versions',
  {
    id: id(),
    companyId: companyId(),
    audience: text({ enum: ['plant', 'contractor'] }).notNull(),
    number: integer().notNull(),
    content: jsonb().$type<CourseContent>().notNull(),
    publishedBy: text('published_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.companyId, t.id), unique().on(t.companyId, t.audience, t.number)],
).enableRLS();

/** What someone answered, passed or not. The app can add them, never change or delete them. */
export const inductionAttempts = pgTable(
  'induction_attempts',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    versionId: uuid('version_id').notNull(),
    answers: integer().array().notNull(),
    correct: integer().notNull(),
    takenOn: date('taken_on').notNull(),
    /** Only when it was passed. Later versions do not change it. */
    expiresOn: date('expires_on'),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.companyId, t.id),
    index().on(t.companyId, t.personId),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.versionId],
      foreignColumns: [courseVersions.companyId, courseVersions.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Says that an exam does not count, like when someone else took it. The original stays. */
export const inductionCorrections = pgTable(
  'induction_corrections',
  {
    attemptId: uuid('attempt_id').primaryKey(),
    companyId: companyId(),
    reason: text().notNull(),
    correctedBy: text('corrected_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.companyId, t.attemptId],
      foreignColumns: [inductionAttempts.companyId, inductionAttempts.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** One link per person. Only a fingerprint of the token is kept. */
export const inductionLinks = pgTable(
  'induction_links',
  {
    personId: uuid('person_id').primaryKey(),
    companyId: companyId(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: time('expires_at').notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
