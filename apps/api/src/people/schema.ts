import { boolean, foreignKey, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id } from '../db/columns.js';
import { positions } from '../equipment/positions.js';

export const people = pgTable(
  'people',
  {
    id: id(),
    companyId: companyId(),
    /** The plant's own number. It tells an import who is already here. */
    employeeNumber: text('employee_number').notNull(),
    name: text().notNull(),
    positionId: uuid('position_id').notNull(),
    size: text().notNull(),
    /** Random. A lost badge gets a new one, and the old one stops working. */
    badgeCode: text('badge_code').notNull().unique(),
    /** Changes with every photo, and names its files. */
    photoId: uuid('photo_id'),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.companyId, t.id),
    unique().on(t.companyId, t.employeeNumber),
    foreignKey({
      columns: [t.companyId, t.positionId],
      foreignColumns: [positions.companyId, positions.id],
    }),
  ],
).enableRLS();
