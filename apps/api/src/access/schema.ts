import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Client companies. Every other table in `public` points here through `company_id`. */
export const companies = pgTable('companies', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();
