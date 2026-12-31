import { eq, inArray } from 'drizzle-orm';
import { day, type Topic } from '../copies/topic.js';
import { equipment } from '../equipment/schema.js';
import { replacementReasons } from './reasons.js';
import { orderItems, orderPeople, orders, replacements } from './schema.js';

const ordersTopic: Topic = {
  name: 'Pedidos',
  tables: ['orders', 'order_items'],
  columns: [
    ['Fecha', 0.12],
    ['Pidió', 0.25],
    ['Qué pidió', 0.4],
    ['Anulado el', 0.12],
  ],
  rows: async (tx, { limit, offset }) => {
    const found = await tx
      .select()
      .from(orders)
      .orderBy(orders.createdAt, orders.id)
      .limit(limit)
      .offset(offset);
    const ids = found.map(({ id }) => id);
    const items = Map.groupBy(
      await tx
        .select()
        .from(orderItems)
        .where(inArray(orderItems.orderId, ids))
        .orderBy(orderItems.name, orderItems.size),
      (item) => item.orderId,
    );
    return found.map((order) => [
      day(order.createdAt),
      order.orderedBy,
      (items.get(order.id) ?? [])
        .map(({ name, size, quantity }) => `${quantity} ${name}${size && `, talla ${size}`}`)
        .join('\n'),
      day(order.cancelledAt),
    ]);
  },
};

const orderedForTopic: Topic = {
  name: 'Para quién se pidió',
  tables: ['order_people'],
  columns: [
    ['Fecha', 0.12],
    ['Pidió', 0.25],
    ['Persona', 0.3],
    ['Equipo', 0.3],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select({ order: orders, personId: orderPeople.personId, item: equipment.name })
        .from(orderPeople)
        .innerJoin(orders, eq(orders.id, orderPeople.orderId))
        .innerJoin(equipment, eq(equipment.id, orderPeople.equipmentId))
        .orderBy(orders.createdAt, orders.id, orderPeople.equipmentId, orderPeople.personId)
        .limit(limit)
        .offset(offset)
    ).map(({ order, personId, item }) => [
      day(order.createdAt),
      order.orderedBy,
      names.get(personId) ?? '',
      item,
    ]),
};

const replacementsTopic: Topic = {
  name: 'Reemplazos que pidieron',
  tables: ['replacements'],
  columns: [
    ['Fecha', 0.12],
    ['Persona', 0.3],
    ['Equipo', 0.3],
    ['Motivo', 0.2],
    ['No se aceptó el', 0.15],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select({ asked: replacements, item: equipment.name })
        .from(replacements)
        .innerJoin(equipment, eq(equipment.id, replacements.equipmentId))
        .orderBy(replacements.createdAt, replacements.id)
        .limit(limit)
        .offset(offset)
    ).map(({ asked, item }) => [
      day(asked.createdAt),
      names.get(asked.personId) ?? '',
      item,
      replacementReasons[asked.reason],
      day(asked.refusedAt),
    ]),
};

export const orderTopics = [ordersTopic, orderedForTopic, replacementsTopic];
