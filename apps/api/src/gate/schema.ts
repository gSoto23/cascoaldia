import type {
  DeviceReport,
  EntryReason,
  Mark,
  Seen,
  StationSettings,
  TrainingPicture,
} from '@radarepp/schema';
import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id, time } from '../db/columns.js';
import { people } from '../people/schema.js';

/** Phones of the guards. One that was disconnected stays, to name its entries. */
export const gatePhones = pgTable(
  'gate_phones',
  {
    id: id(),
    companyId: companyId(),
    name: text().notNull(),
    /** First of the code in the QR, and then of the phone's own token. */
    tokenHash: text('token_hash').notNull().unique(),
    /** Only of the code in the QR. */
    expiresAt: time('expires_at').notNull(),
    connectedAt: time('connected_at'),
    lastSeenAt: time('last_seen_at'),
    disconnectedAt: time('disconnected_at'),
    /** What it said about itself the last time. Empty until the first one. */
    kind: text().$type<DeviceReport['kind']>(),
    version: text(),
    camera: boolean(),
    model: text(),
    waiting: integer().notNull().default(0),
    /** When who runs the platform was told that it stopped. */
    stoppedNoticeAt: time('stopped_notice_at'),
    createdBy: text('created_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.companyId, t.id)],
).enableRLS();

/** Every scan, with what the phone decided. The app can add them, never change or delete them. */
export const gateEntries = pgTable(
  'gate_entries',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    phoneId: uuid('phone_id').notNull(),
    /** Empty for a badge that is not on the list. */
    personId: uuid('person_id'),
    passed: boolean().notNull(),
    reasons: jsonb().$type<EntryReason[]>().notNull(),
    scannedAt: time('scanned_at').notNull(),
    listMadeAt: time('list_made_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.companyId, t.id),
    index().on(t.companyId, t.personId),
    index().on(t.companyId, t.scannedAt),
    foreignKey({
      columns: [t.companyId, t.phoneId],
      foreignColumns: [gatePhones.companyId, gatePhones.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Who checked by hand someone that a station stopped. Once is enough for the whole team. */
export const gateReviews = pgTable(
  'gate_reviews',
  {
    companyId: companyId(),
    entryId: uuid('entry_id').notNull(),
    /** The manager, or the phone of the guard. */
    reviewedBy: text('reviewed_by').notNull(),
    /** The person was right, and the station was not. */
    wore: boolean().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.companyId, t.entryId] }),
    index().on(t.companyId, t.createdAt),
    foreignKey({
      columns: [t.companyId, t.entryId],
      foreignColumns: [gateEntries.companyId, gateEntries.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** What the managers were already told that day, so they are told once. */
export const gateNotices = pgTable(
  'gate_notices',
  {
    companyId: companyId(),
    day: date().notNull(),
    /** The id of a person, or of the contractor that stops all of its people. */
    subjectId: uuid('subject_id').notNull(),
    /** It is another notice when the same person passed with something missing. */
    passed: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.companyId, t.day, t.subjectId, t.passed] })],
).enableRLS();

/** What the stations check. Without a row, what `StationService` says. */
export const stationSettings = pgTable('station_settings', {
  companyId: companyId().primaryKey(),
  face: boolean().notNull(),
  /** Keeps the pictures where the model doubted or was wrong. */
  training: boolean().notNull().default(false),
  checks: jsonb().$type<StationSettings['checks']>().notNull(),
}).enableRLS();

/** What the model learns from. The picture is in the store, under the id. */
export const trainingPictures = pgTable(
  'training_pictures',
  {
    /** The one of the entry, so sending it twice keeps it once. */
    id: uuid().primaryKey(),
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    why: text().$type<TrainingPicture['why']>().notNull(),
    /** What the model answered. A person says later if it was right. */
    saw: jsonb().$type<Seen[]>().notNull(),
    /** Empty until a person looks at it. */
    marks: jsonb().$type<Mark[]>(),
    /** Of the picture, known when it is marked. */
    width: integer(),
    height: integer(),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.companyId, t.personId),
    index().on(t.companyId, t.createdAt),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Who accepted the terms, and then asked not to be used to teach the model. */
export const trainingRefusals = pgTable(
  'training_refusals',
  {
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.companyId, t.personId] }),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
