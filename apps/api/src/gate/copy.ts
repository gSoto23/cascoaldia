import { TIME_ZONE } from '@radarepp/rules';
import { reasonText } from '@radarepp/schema';
import { eq } from 'drizzle-orm';
import { day, type Topic, yes } from '../copies/topic.js';
import { gateEntries, gatePhones, stationSettings } from './schema.js';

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
    ['Lo que revisa', 0.8],
  ],
  rows: async (tx, { limit, offset }) =>
    (await tx.select().from(stationSettings).limit(limit).offset(offset)).map((settings) => [
      yes(settings.face),
      JSON.stringify(settings.checks),
    ]),
};

export const gateTopics = [entriesTopic, phonesTopic, stationTopic];
