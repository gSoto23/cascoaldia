import { index, pgTable, text } from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id } from '../db/columns.js';

/** Who took everything, and when. The app can add them, never change or delete them. */
export const accountCopies = pgTable(
  'account_copies',
  {
    id: id(),
    companyId: companyId(),
    takenBy: text('taken_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.companyId, t.createdAt)],
).enableRLS();
