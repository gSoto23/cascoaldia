import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id } from '../db/columns.js';
import { positions } from '../equipment/positions.js';

export const people = pgTable(
  'people',
  {
    id: id(),
    companyId: companyId(),
    kind: text({ enum: ['plant', 'contractor'] })
      .notNull()
      .default('plant'),
    /** The plant's own number. It tells an import who is already here. */
    employeeNumber: text('employee_number'),
    name: text().notNull(),
    positionId: uuid('position_id').notNull(),
    size: text(),
    /** Random. A lost badge gets a new one, and the old one stops working. */
    badgeCode: text('badge_code').notNull().unique(),
    /** Changes with every photo, and names its files. */
    photoId: uuid('photo_id'),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'plant_people_have_number_and_size',
      sql`${t.kind} = 'contractor' or (${t.employeeNumber} is not null and ${t.size} is not null)`,
    ),
    unique().on(t.companyId, t.id),
    unique().on(t.companyId, t.employeeNumber),
    foreignKey({
      columns: [t.companyId, t.positionId],
      foreignColumns: [positions.companyId, positions.id],
    }),
  ],
).enableRLS();
