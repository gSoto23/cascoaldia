import type { ReplacementReason } from '@radarepp/schema';
import { sql } from 'drizzle-orm';
import {
  index,
  check,
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';
import { createdAt, id, time } from '../db/columns.js';
import { equipment } from '../equipment/schema.js';
import { people } from '../people/schema.js';

/** What was asked for, as it was asked for. The app can only cancel it. */
export const orders = pgTable(
  'orders',
  {
    id: uuid().primaryKey(),
    companyId: companyId(),
    orderedBy: text('ordered_by').notNull(),
    createdAt: createdAt(),
    cancelledAt: time('cancelled_at'),
  },
  (t) => [unique().on(t.companyId, t.id)],
).enableRLS();

const orderId = () => uuid('order_id').notNull();
const equipmentId = () => uuid('equipment_id').notNull();

export const orderItems = pgTable(
  'order_items',
  {
    companyId: companyId(),
    orderId: orderId(),
    equipmentId: equipmentId(),
    /** Empty when it is not bought by size. */
    size: text().notNull(),
    /** As it was called that day. */
    name: text().notNull(),
    quantity: integer().notNull(),
  },
  (t) => [
    index().on(t.companyId, t.orderId),
    primaryKey({ columns: [t.orderId, t.equipmentId, t.size] }),
    check('order_items_have_quantity', sql`${t.quantity} > 0`),
    foreignKey({
      columns: [t.companyId, t.orderId],
      foreignColumns: [orders.companyId, orders.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.equipmentId],
      foreignColumns: [equipment.companyId, equipment.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Who each thing was asked for, so nobody asks for it twice before it is handed out. */
export const orderPeople = pgTable(
  'order_people',
  {
    companyId: companyId(),
    orderId: orderId(),
    equipmentId: equipmentId(),
    personId: uuid('person_id').notNull(),
  },
  (t) => [
    index().on(t.companyId, t.orderId),
    primaryKey({ columns: [t.orderId, t.equipmentId, t.personId] }),
    foreignKey({
      columns: [t.companyId, t.orderId],
      foreignColumns: [orders.companyId, orders.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.equipmentId],
      foreignColumns: [equipment.companyId, equipment.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** What a worker asked to replace. It stays open until it is handed out, or the manager says no. */
export const replacements = pgTable(
  'replacements',
  {
    id: id(),
    companyId: companyId(),
    personId: uuid('person_id').notNull(),
    equipmentId: equipmentId(),
    reason: text().$type<ReplacementReason>().notNull(),
    createdAt: createdAt(),
    refusedAt: time('refused_at'),
  },
  (t) => [
    index().on(t.companyId, t.personId),
    foreignKey({
      columns: [t.companyId, t.personId],
      foreignColumns: [people.companyId, people.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.companyId, t.equipmentId],
      foreignColumns: [equipment.companyId, equipment.id],
    }).onDelete('cascade'),
  ],
).enableRLS();
