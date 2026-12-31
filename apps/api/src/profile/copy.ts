import { day, type Topic } from '../copies/topic.js';
import { writtenIdNumber } from '@radarepp/schema';
import { facePermissions, joinRequests, workerTerms } from './schema.js';

const termsTopic: Topic = {
  name: 'Términos aceptados',
  tables: ['worker_terms'],
  columns: [
    ['Persona', 0.3],
    ['Versión del texto', 0.2],
    ['Aceptó el', 0.12],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select()
        .from(workerTerms)
        .orderBy(workerTerms.acceptedAt, workerTerms.personId, workerTerms.version)
        .limit(limit)
        .offset(offset)
    ).map((one) => [names.get(one.personId) ?? '', one.version, day(one.acceptedAt)]),
};

const facesTopic: Topic = {
  name: 'Permisos para usar la cara',
  tables: ['face_permissions'],
  columns: [
    ['Persona', 0.3],
    ['Versión del texto', 0.2],
    ['Aceptó el', 0.12],
    ['Lo quitó el', 0.12],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select()
        .from(facePermissions)
        .orderBy(facePermissions.acceptedAt, facePermissions.id)
        .limit(limit)
        .offset(offset)
    ).map((one) => [
      names.get(one.personId) ?? '',
      one.version,
      day(one.acceptedAt),
      day(one.withdrawnAt),
    ]),
};

const states = { waiting: 'Por aprobar', approved: 'Aprobado', refused: 'No se aprobó' };

const joinsTopic: Topic = {
  name: 'Quieren unirse',
  tables: ['join_requests'],
  columns: [
    ['Fecha', 0.12],
    ['Nombre', 0.3],
    ['Cédula', 0.14],
    ['Estado', 0.15],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select()
        .from(joinRequests)
        .orderBy(joinRequests.createdAt, joinRequests.id)
        .limit(limit)
        .offset(offset)
    ).map((one) => [
      day(one.createdAt),
      one.name,
      writtenIdNumber(one.idNumber),
      states[one.state],
    ]),
};

export const profileTopics = [termsTopic, facesTopic, joinsTopic];
