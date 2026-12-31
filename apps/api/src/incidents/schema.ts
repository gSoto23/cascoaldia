import type { IncidentEnd } from '@radarepp/schema';
import {
  boolean,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt } from '../db/columns.js';
import { people } from '../people/schema.js';

/** Something that happened to the data of the account, and who was told about it. */
export const incidents = pgTable(
  'incidents',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    occurredOn: date('occurred_on').notNull(),
    knownOn: date('known_on').notNull(),
    nature: text().notNull(),
    data: text().notNull(),
    actions: text().notNull(),
    contact: text().notNull(),
    everyone: boolean().notNull(),
    others: text().notNull(),
    registeredBy: text('registered_by').notNull(),
    peopleToldOn: date('people_told_on'),
    peopleToldBy: text('people_told_by'),
    peopleToldHow: text('people_told_how'),
    agencyToldOn: date('agency_told_on'),
    agencyToldBy: text('agency_told_by'),
    agencyToldHow: text('agency_told_how'),
    outcome: text().$type<IncidentEnd['outcome']>(),
    review: text(),
    endedBy: text('ended_by'),
    endedOn: date('ended_on'),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.companyId, t.id)],
).enableRLS();

/** Who of the list was affected, as it was the day it was written. */
export const incidentPeople = pgTable(
  'incident_people',
  {
    companyId: companyId(),
    incidentId: uuid('incident_id').notNull(),
    personId: uuid('person_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.incidentId, t.personId] }),
    index().on(t.companyId, t.personId),
    foreignKey({
      columns: [t.companyId, t.incidentId],
      foreignColumns: [incidents.companyId, incidents.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
