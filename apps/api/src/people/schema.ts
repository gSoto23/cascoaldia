import type { Sizes } from '@radarepp/schema';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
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
    /** The cédula. The column keeps its first name so the previous version still runs. */
    idNumber: text('employee_number'),
    name: text().notNull(),
    positionId: uuid('position_id').notNull(),
    /** Only for the previous version, which still runs while this one starts. */
    size: text(),
    sizes: jsonb().$type<Sizes>().notNull().default({}),
    /** Who to call if something happens to them. */
    emergencyName: text('emergency_name'),
    emergencyPhone: text('emergency_phone'),
    /** Random. A lost badge gets a new one, and the old one stops working. */
    badgeCode: text('badge_code').notNull().unique(),
    /** Changes with every photo, and names its files. */
    photoId: uuid('photo_id'),
    /** Sent by the person. It becomes the photo when the manager approves it. */
    proposedPhotoId: uuid('proposed_photo_id'),
    /** The last one they sent was not good, and they have not sent another. */
    photoRefused: boolean('photo_refused').notNull().default(false),
    active: boolean().notNull().default(true),
    /** The last day of whoever is not active. The accounts pay for that month too. */
    leftOn: date('left_on'),
    createdAt: createdAt(),
  },
  (t) => [
    check('plant_people_have_number', sql`${t.kind} = 'contractor' or ${t.idNumber} is not null`),
    check(
      'emergency_contact_is_complete',
      sql`(${t.emergencyName} is null) = (${t.emergencyPhone} is null)`,
    ),
    unique().on(t.companyId, t.id),
    unique().on(t.companyId, t.idNumber),
    foreignKey({
      columns: [t.companyId, t.positionId],
      foreignColumns: [positions.companyId, positions.id],
    }),
  ],
).enableRLS();
