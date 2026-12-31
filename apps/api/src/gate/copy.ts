import { TIME_ZONE } from '@radarepp/rules';
import { reasonText } from '@radarepp/schema';
import { eq } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { type CopyFile, day, type Names, pathOf, type Topic, yes } from '../copies/topic.js';
import {
  gateEntries,
  gatePhones,
  gateReviews,
  stationSettings,
  trainingPictures,
  trainingRefusals,
} from './schema.js';
import { trainingKey } from './training.service.js';

const clock = new Intl.DateTimeFormat('es-CR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: TIME_ZONE,
});

const entriesTopic: Topic = {
  name: 'Ingresos',
  tables: ['gate_entries'],
  columns: [
    ['Fecha', 0.12],
    ['Hora', 0.1],
    ['Persona', 0.3],
    ['Resultado', 0.1],
    ['Motivo', 0.6],
    ['Celular', 0.25],
    ['Fecha de su lista', 0.16],
    ['Hora de su lista', 0.15],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select({ entry: gateEntries, phone: gatePhones.name })
        .from(gateEntries)
        .innerJoin(gatePhones, eq(gatePhones.id, gateEntries.phoneId))
        .orderBy(gateEntries.scannedAt, gateEntries.id)
        .limit(limit)
        .offset(offset)
    ).map(({ entry, phone }) => [
      day(entry.scannedAt),
      clock.format(entry.scannedAt),
      entry.personId ? (names.get(entry.personId) ?? '') : 'Carné desconocido',
      entry.passed ? 'Pasó' : 'No pasó',
      entry.reasons.map(reasonText).join(' '),
      phone,
      day(entry.listMadeAt),
      clock.format(entry.listMadeAt),
    ]),
};

const reviewsTopic: Topic = {
  name: 'Revisiones de la estación',
  tables: ['gate_reviews'],
  columns: [
    ['Fecha del ingreso', 0.16],
    ['Persona', 0.3],
    ['Resultado', 0.2],
    ['Lo revisó', 0.3],
    ['Fecha', 0.12],
    ['Hora', 0.1],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select({ review: gateReviews, entry: gateEntries })
        .from(gateReviews)
        .innerJoin(gateEntries, eq(gateEntries.id, gateReviews.entryId))
        .orderBy(gateReviews.createdAt, gateReviews.entryId)
        .limit(limit)
        .offset(offset)
    ).map(({ review, entry }) => [
      day(entry.scannedAt),
      names.get(entry.personId ?? '') ?? '',
      review.wore ? 'Sí cumplía' : 'No cumplía',
      review.reviewedBy,
      day(review.createdAt),
      clock.format(review.createdAt),
    ]),
};

const phonesTopic: Topic = {
  name: 'Celulares de portería',
  tables: ['gate_phones'],
  columns: [
    ['Nombre', 0.3],
    ['Lo agregó', 0.25],
    ['Agregado el', 0.12],
    ['Conectado el', 0.13],
    ['Visto por última vez', 0.18],
    ['Desconectado el', 0.15],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select()
        .from(gatePhones)
        .orderBy(gatePhones.createdAt, gatePhones.id)
        .limit(limit)
        .offset(offset)
    ).map((phone) => [
      phone.name,
      phone.createdBy,
      day(phone.createdAt),
      day(phone.connectedAt),
      day(phone.lastSeenAt),
      day(phone.disconnectedAt),
    ]),
};

const stationTopic: Topic = {
  name: 'Estación RADAR',
  tables: ['station_settings'],
  columns: [
    ['Compara la cara', 0.2],
    ['Guarda fotos para mejorar', 0.2],
    ['Lo que revisa', 0.8],
  ],
  rows: async (tx, { limit, offset }) =>
    (await tx.select().from(stationSettings).limit(limit).offset(offset)).map((settings) => [
      yes(settings.face),
      yes(settings.training),
      JSON.stringify(settings.checks),
    ]),
};

const whyKept = {
  doubt: 'El modelo dudó',
  missed: 'No vio algo que sí traía',
  wrong: 'Vio algo que no traía',
};

const trainingPath = (name: string, id: string) => pathOf('fotos-de-la-estacion', name, id, 'jpg');

const trainingTopic: Topic = {
  name: 'Fotos de la estación',
  tables: ['training_pictures'],
  columns: [
    ['Fecha', 0.12],
    ['Persona', 0.3],
    ['Por qué se guardó', 0.3],
    ['Archivo', 0.6],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select()
        .from(trainingPictures)
        .orderBy(trainingPictures.createdAt, trainingPictures.id)
        .limit(limit)
        .offset(offset)
    ).map(({ id, personId, why, createdAt }) => {
      const name = names.get(personId) ?? '';
      return [day(createdAt), name, whyKept[why], trainingPath(name, id)];
    }),
};

const refusalsTopic: Topic = {
  name: 'Sin permiso para sus fotos',
  tables: ['training_refusals'],
  columns: [
    ['Persona', 0.4],
    ['Lo retiró el', 0.2],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select()
        .from(trainingRefusals)
        .orderBy(trainingRefusals.createdAt, trainingRefusals.personId)
        .limit(limit)
        .offset(offset)
    ).map((one) => [names.get(one.personId) ?? '', day(one.createdAt)]),
};

export async function trainingFiles(
  tx: Transaction,
  companyId: string,
  names: Names,
): Promise<CopyFile[]> {
  const found = await tx
    .select({ id: trainingPictures.id, personId: trainingPictures.personId })
    .from(trainingPictures);
  return found.map(({ id, personId }) => ({
    path: trainingPath(names.get(personId) ?? '', id),
    key: trainingKey(companyId, id),
  }));
}

export const gateTopics = [
  entriesTopic,
  reviewsTopic,
  phonesTopic,
  stationTopic,
  trainingTopic,
  refusalsTopic,
];
