import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Picture } from '@radarepp/schema';
import { companyId } from '../access/schema.js';
import { createdAt, id } from '../db/columns.js';
import { people } from '../people/schema.js';
import { positions } from './positions.js';

// Foreign keys skip row level security, so every one of them includes the company.

export { positions };

/** What each company hands out. `picture` names a drawing of the app. */
export const equipment = pgTable(
  'equipment',
  {
    id: id(),
    companyId: companyId(),
    name: text().notNull(),
    picture: text().$type<Picture>().notNull(),
    lifeDays: integer('life_days').notNull(),
    /** It is bought by size. */
    sized: boolean().notNull().default(false),
    doTip: text('do_tip').notNull(),
    dontTip: text('dont_tip').notNull(),
  },
  (t) => [unique().on(t.companyId, t.id), unique().on(t.companyId, t.name)],
).enableRLS();

/** Which equipment each position needs. */
export const positionEquipment = pgTable(
  'position_equipment',
  {
    companyId: companyId(),
    positionId: uuid('position_id').notNull(),
    equipmentId: uuid('equipment_id').notNull(),
  },
  (t) => [
    index().on(t.companyId),
    primaryKey({ columns: [t.positionId, t.equipmentId] }),
    foreignKey({
      columns: [t.companyId, t.positionId],
      foreignColumns: [positions.companyId, positions.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.equipmentId],
      foreignColumns: [equipment.companyId, equipment.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Signed deliveries, and checks of what contractors bring. The app can add them, never change or delete them. */
export const deliveries = pgTable(
  'deliveries',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    kind: text({ enum: ['delivered', 'checked'] })
      .notNull()
      .default('delivered'),
    deliveredOn: date('delivered_on').notNull(),
    deliveredBy: text('delivered_by').notNull(),
    signature: text(),
    createdAt: createdAt(),
  },
  (t) => [
    check('deliveries_are_signed', sql`${t.kind} = 'checked' or ${t.signature} is not null`),
    unique().on(t.companyId, t.id),
    index().on(t.companyId, t.personId),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

export const deliveryItems = pgTable(
  'delivery_items',
  {
    companyId: companyId(),
    deliveryId: uuid('delivery_id').notNull(),
    equipmentId: uuid('equipment_id').notNull(),
    /** As it was called that day, even if the catalog changes later. */
    name: text().notNull(),
    expiresOn: date('expires_on').notNull(),
  },
  (t) => [
    index().on(t.companyId, t.deliveryId),
    primaryKey({ columns: [t.deliveryId, t.equipmentId] }),
    foreignKey({
      columns: [t.companyId, t.deliveryId],
      foreignColumns: [deliveries.companyId, deliveries.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.equipmentId],
      foreignColumns: [equipment.companyId, equipment.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Says that a delivery was a mistake. The original stays, and stops counting. */
export const deliveryCorrections = pgTable(
  'delivery_corrections',
  {
    deliveryId: uuid('delivery_id').primaryKey(),
    companyId: companyId(),
    reason: text().notNull(),
    correctedBy: text('corrected_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.companyId, t.deliveryId),
    foreignKey({
      columns: [t.companyId, t.deliveryId],
      foreignColumns: [deliveries.companyId, deliveries.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
