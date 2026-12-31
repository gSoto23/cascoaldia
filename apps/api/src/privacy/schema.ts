import type { RequestAnswer, RequestKind } from '@radarepp/schema';
import { date, foreignKey, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt } from '../db/columns.js';
import { people } from '../people/schema.js';

/** What someone asked about their own data, and what they were told. It is only completed. */
export const dataRequests = pgTable(
  'data_requests',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    /** Empty for someone who is not on the list. */
    personId: uuid('person_id'),
    name: text().notNull(),
    kind: text().$type<RequestKind>().notNull(),
    detail: text().notNull(),
    /** Where to answer. Empty when it came from the profile, which shows the answer. */
    contact: text().notNull().default(''),
    receivedOn: date('received_on').notNull(),
    /** Empty when it came from the profile. */
    registeredBy: text('registered_by'),
    /** Something was missing. The law lets the plant ask only once. */
    question: text(),
    askedOn: date('asked_on'),
    reply: text(),
    repliedOn: date('replied_on'),
    outcome: text().$type<RequestAnswer['outcome']>(),
    answer: text(),
    answeredBy: text('answered_by'),
    answeredOn: date('answered_on'),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.companyId, t.personId),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
