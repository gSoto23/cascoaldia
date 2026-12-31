import { asc, eq, inArray, isNotNull } from 'drizzle-orm';
import { day, type FileList, noted, pathOf, type Topic, yes } from '../copies/topic.js';
import { written } from '../reports/report.js';
import { positions } from './positions.js';
import {
  deliveries,
  deliveryCorrections,
  deliveryItems,
  equipment,
  positionEquipment,
} from './schema.js';

const signaturePath = (deliveredOn: string, name: string, id: string) =>
  pathOf('firmas', `${deliveredOn} ${name}`, id, 'png');

const catalogTopic: Topic = {
  name: 'Equipo de protección',
  tables: ['equipment'],
  columns: [
    ['Equipo', 0.3],
    ['Dibujo', 0.15],
    ['Días que vale', 0.13],
    ['Va por talla', 0.12],
    ['Lo que hay que hacer', 0.5],
    ['Lo que no', 0.5],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select()
        .from(equipment)
        .orderBy(equipment.name, equipment.id)
        .limit(limit)
        .offset(offset)
    ).map((item) => [
      item.name,
      item.picture,
      item.lifeDays,
      yes(item.sized),
      item.doTip,
      item.dontTip,
    ]),
};

const positionsTopic: Topic = {
  name: 'Puestos',
  tables: ['positions', 'position_equipment'],
  columns: [
    ['Puesto', 0.3],
    ['Equipo que necesita', 0.7],
  ],
  rows: async (tx, { limit, offset }) => {
    const found = await tx
      .select()
      .from(positions)
      .orderBy(positions.name, positions.id)
      .limit(limit)
      .offset(offset);
    const needed = await tx
      .select({ positionId: positionEquipment.positionId, name: equipment.name })
      .from(positionEquipment)
      .innerJoin(equipment, eq(equipment.id, positionEquipment.equipmentId))
      .orderBy(equipment.name);
    const byPosition = Map.groupBy(needed, (one) => one.positionId);
    return found.map(({ id, name }) => [
      name,
      (byPosition.get(id) ?? []).map((one) => one.name).join('\n'),
    ]);
  },
};

const deliveriesTopic: Topic = {
  name: 'Entregas',
  tables: ['deliveries', 'delivery_items', 'delivery_corrections'],
  columns: [
    ['Fecha', 0.12],
    ['Persona', 0.3],
    ['Qué fue', 0.14],
    ['Equipo y hasta cuándo vale', 0.4],
    ['Responsable', 0.25],
    ['Nota', 0.4],
    ['Firma', 0.6],
  ],
  rows: async (tx, { limit, offset }, names) => {
    const found = await tx
      .select({ delivery: deliveries, correction: deliveryCorrections })
      .from(deliveries)
      .leftJoin(deliveryCorrections, eq(deliveryCorrections.deliveryId, deliveries.id))
      .orderBy(deliveries.createdAt, deliveries.id)
      .limit(limit)
      .offset(offset);
    const items = Map.groupBy(
      await tx
        .select()
        .from(deliveryItems)
        .where(
          inArray(
            deliveryItems.deliveryId,
            found.map(({ delivery }) => delivery.id),
          ),
        )
        .orderBy(asc(deliveryItems.name)),
      (item) => item.deliveryId,
    );
    return found.map(({ delivery, correction }) => {
      const name = names.get(delivery.personId) ?? '';
      return [
        day(delivery.deliveredOn),
        name,
        delivery.kind === 'checked' ? 'Revisión' : 'Entrega',
        (items.get(delivery.id) ?? [])
          .map((item) => `${item.name}: ${written(item.expiresOn)}`)
          .join('\n'),
        delivery.deliveredBy,
        noted(correction?.reason ?? null, correction?.correctedBy ?? null),
        delivery.signature ? signaturePath(delivery.deliveredOn, name, delivery.id) : '',
      ];
    });
  },
};

export const equipmentTopics = [positionsTopic, catalogTopic, deliveriesTopic];

export const signatureFiles: FileList = async (tx, _, names) => {
  const found = await tx
    .select({
      id: deliveries.id,
      personId: deliveries.personId,
      on: deliveries.deliveredOn,
      key: deliveries.signature,
    })
    .from(deliveries)
    .where(isNotNull(deliveries.signature));
  return found.flatMap(({ id, personId, on, key }) =>
    key ? [{ path: signaturePath(on, names.get(personId) ?? '', id), key }] : [],
  );
};
