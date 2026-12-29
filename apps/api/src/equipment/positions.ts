import { pgTable, text, unique } from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { id } from '../db/columns.js';

export const positions = pgTable(
  'positions',
  { id: id(), companyId: companyId(), name: text().notNull() },
  (t) => [unique().on(t.companyId, t.id), unique().on(t.companyId, t.name)],
).enableRLS();
