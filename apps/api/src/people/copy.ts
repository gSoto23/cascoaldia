import { writtenIdNumber, writtenSizes } from '@radarepp/schema';
import { type CopyFile, day, pathOf, type Topic, yes } from '../copies/topic.js';
import type { Transaction } from '../db/database.js';
import { positions } from '../equipment/positions.js';
import { photoKeys } from './photo-keys.js';
import { people } from './schema.js';
import { eq, isNotNull, or } from 'drizzle-orm';

const photoPath = (name: string, id: string) => pathOf('fotos', name, id, 'jpg');

export const peopleTopic: Topic = {
  name: 'Usuarios',
  tables: ['people'],
  columns: [
    ['Nombre', 0.3],
    ['Cédula', 0.14],
    ['Tipo', 0.12],
    ['Puesto', 0.2],
    ['Tallas', 0.25],
    ['Contacto de emergencia', 0.25],
    ['Teléfono de emergencia', 0.2],
    ['Código del carné', 0.25],
    ['Activo', 0.08],
    ['En la lista desde', 0.14],
    ['Salió el', 0.12],
    ['Foto', 0.5],
    ['Foto por aprobar', 0.5],
    ['Le devolvieron la foto', 0.18],
  ],
  rows: async (tx, { limit, offset }) => {
    const found = await tx
      .select({ person: people, position: positions.name })
      .from(people)
      .innerJoin(positions, eq(positions.id, people.positionId))
      .orderBy(people.name, people.id)
      .limit(limit)
      .offset(offset);
    return found.map(({ person, position }) => [
      person.name,
      person.idNumber ? writtenIdNumber(person.idNumber) : '',
      person.kind === 'contractor' ? 'Contratista' : 'Planta',
      position,
      writtenSizes(person.sizes),
      person.emergencyName ?? '',
      person.emergencyPhone ?? '',
      person.badgeCode,
      yes(person.active),
      day(person.createdAt),
      day(person.leftOn),
      person.photoId ? photoPath(person.name, person.photoId) : '',
      person.proposedPhotoId ? photoPath(person.name, person.proposedPhotoId) : '',
      yes(person.photoRefused),
    ]);
  },
};

export async function photoFiles(tx: Transaction, companyId: string): Promise<CopyFile[]> {
  const found = await tx
    .select({ name: people.name, photoId: people.photoId, proposed: people.proposedPhotoId })
    .from(people)
    .where(or(isNotNull(people.photoId), isNotNull(people.proposedPhotoId)));
  return found.flatMap(({ name, photoId, proposed }) =>
    [photoId, proposed].flatMap((id) =>
      id ? [{ path: photoPath(name, id), key: photoKeys(companyId, id).full }] : [],
    ),
  );
}
