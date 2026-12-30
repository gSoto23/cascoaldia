import { REQUIREMENTS } from '@radarepp/schema';
import { sql } from 'drizzle-orm';
import {
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id, time } from '../db/columns.js';
import { people } from '../people/schema.js';

export const contractors = pgTable(
  'contractors',
  {
    id: id(),
    companyId: companyId(),
    name: text().notNull(),
    /** Of the company, never of a person. */
    legalId: text('legal_id').notNull(),
    contactName: text('contact_name').notNull(),
    contactEmail: text('contact_email').notNull(),
    contactPhone: text('contact_phone').notNull(),
    requirements: text({ enum: REQUIREMENTS })
      .array()
      .notNull()
      .default(sql`'{}'`),
  },
  (t) => [unique().on(t.companyId, t.id), unique().on(t.companyId, t.name)],
).enableRLS();

const contractorId = () => uuid('contractor_id').notNull();

/** One link per contractor. Only a fingerprint of the token is kept. */
export const contractorLinks = pgTable(
  'contractor_links',
  {
    contractorId: uuid('contractor_id').primaryKey(),
    companyId: companyId(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: time('expires_at').notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.companyId, t.contractorId],
      foreignColumns: [contractors.companyId, contractors.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

export const contractorDocuments = pgTable(
  'contractor_documents',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    contractorId: contractorId(),
    kind: text({ enum: REQUIREMENTS }).notNull(),
    fileType: text('file_type', { enum: ['application/pdf', 'image/jpeg'] }).notNull(),
    expiresOn: date('expires_on').notNull(),
    status: text({ enum: ['pending', 'approved', 'returned'] })
      .notNull()
      .default('pending'),
    reason: text(),
    reviewedBy: text('reviewed_by'),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.companyId, t.id),
    index().on(t.companyId, t.contractorId),
    foreignKey({
      columns: [t.companyId, t.contractorId],
      foreignColumns: [contractors.companyId, contractors.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/**
 * A person working for a contractor between two dates. Someone who changes company gets another
 * row and stays the same person. Without `person_id`, the manager has not authorized it yet.
 */
export const contractorWorkers = pgTable(
  'contractor_workers',
  {
    id: id(),
    companyId: companyId(),
    contractorId: contractorId(),
    /** Empty only for those listed before it was asked for. */
    idNumber: text('id_number'),
    name: text().notNull(),
    job: text().notNull(),
    personId: uuid('person_id'),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    areas: text().notNull().default(''),
    authorizedBy: text('authorized_by'),
    /** Taken out before the end date. */
    removedAt: time('removed_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.companyId, t.contractorId),
    uniqueIndex('contractor_workers_waiting')
      .on(t.companyId, t.contractorId, t.idNumber)
      .where(sql`${t.personId} is null and ${t.removedAt} is null`),
    foreignKey({
      columns: [t.companyId, t.contractorId],
      foreignColumns: [contractors.companyId, contractors.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Who the manager found on an approved payroll. */
export const payrollPeople = pgTable(
  'payroll_people',
  {
    companyId: companyId(),
    documentId: uuid('document_id').notNull(),
    personId: uuid('person_id').notNull(),
  },
  (t) => [
    index().on(t.companyId, t.documentId),
    primaryKey({ columns: [t.documentId, t.personId] }),
    foreignKey({
      columns: [t.companyId, t.documentId],
      foreignColumns: [contractorDocuments.companyId, contractorDocuments.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
