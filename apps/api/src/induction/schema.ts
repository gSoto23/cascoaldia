import type { CourseContent, MediaKind } from '@radarepp/schema';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id, time } from '../db/columns.js';
import { positions } from '../equipment/positions.js';
import { people } from '../people/schema.js';

/** What some people learn besides the induction. Removing one keeps its exams. */
export const courses = pgTable(
  'courses',
  {
    id: id(),
    companyId: companyId(),
    name: text().notNull(),
    /** Without it nobody passes the gate. */
    required: boolean().notNull(),
    /** The whole plant takes it, whatever their position is. */
    everyone: boolean().notNull().default(false),
    /** Which one of the library. Those the plant writes have none. */
    library: text(),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.companyId, t.id),
    unique().on(t.companyId, t.library),
    uniqueIndex('courses_name')
      .on(t.companyId, t.name)
      .where(sql`${t.active}`),
  ],
).enableRLS();

const courseId = () => uuid('course_id').notNull();

export const positionCourses = pgTable(
  'position_courses',
  { companyId: companyId(), positionId: uuid('position_id').notNull(), courseId: courseId() },
  (t) => [
    index().on(t.companyId),
    primaryKey({ columns: [t.positionId, t.courseId] }),
    foreignKey({
      columns: [t.companyId, t.positionId],
      foreignColumns: [positions.companyId, positions.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.courseId],
      foreignColumns: [courses.companyId, courses.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Given to one person, whatever their position is. */
export const personCourses = pgTable(
  'person_courses',
  { companyId: companyId(), personId: uuid('person_id').notNull(), courseId: courseId() },
  (t) => [
    index().on(t.companyId, t.personId),
    primaryKey({ columns: [t.personId, t.courseId] }),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.courseId],
      foreignColumns: [courses.companyId, courses.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Videos and audios of the lessons. The file is in the store, under the same id. */
export const courseMedia = pgTable(
  'course_media',
  {
    id: id(),
    companyId: companyId(),
    kind: text().$type<MediaKind>().notNull(),
    type: text().notNull(),
    size: integer().notNull(),
    /** Turned into voice. It stays after the file is removed: it was already paid. */
    spoken: integer().notNull().default(0),
    /** Saved whole. Until then it only holds its place. */
    ready: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.companyId, t.createdAt)],
).enableRLS();

/** Every published version of a course, whole. The app can add them, never change or delete them. */
export const courseVersions = pgTable(
  'course_versions',
  {
    id: id(),
    companyId: companyId(),
    /** Of an induction. The other courses have an id. */
    audience: text({ enum: ['plant', 'contractor'] }),
    courseId: uuid('course_id'),
    number: integer().notNull(),
    content: jsonb().$type<CourseContent>().notNull(),
    publishedBy: text('published_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.companyId, t.id),
    unique().on(t.companyId, t.audience, t.number),
    unique().on(t.companyId, t.courseId, t.number),
    check('course_versions_are_of_one_course', sql`num_nonnulls(${t.audience}, ${t.courseId}) = 1`),
    foreignKey({
      columns: [t.companyId, t.courseId],
      foreignColumns: [courses.companyId, courses.id],
    }).onDelete('cascade'),
  ],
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
    index().on(t.companyId, t.attemptId),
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
