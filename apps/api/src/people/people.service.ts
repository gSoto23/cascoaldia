import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ImportResult, ImportRow, People, PersonDetail, PersonInput } from '@casco/schema';
import { and, eq, sql } from 'drizzle-orm';
import { randomBytes, randomUUID } from 'node:crypto';
import { Database, type Transaction } from '../db/database.js';
import { explain } from '../db/errors.js';
import { EquipmentService } from '../equipment/equipment.service.js';
import { FilesService } from '../files/files.service.js';
import { cleanPhoto } from '../files/images.js';
import { today } from '../today.js';
import { people } from './schema.js';

/** Says nothing about the person, and nobody can guess the next one. */
const newBadgeCode = () => randomBytes(16).toString('base64url');

const photoKeys = (companyId: string, photoId: string) => ({
  full: `${companyId}/photos/${photoId}.jpg`,
  small: `${companyId}/photos/${photoId}-small.webp`,
});

@Injectable()
export class PeopleService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  list(companyId: string): Promise<People> {
    return this.database.withCompany(companyId, async (tx) => ({
      today: today(),
      people: await this.read(tx),
    }));
  }

  detail(companyId: string, id: string): Promise<PersonDetail> {
    return this.database.withCompany(companyId, async (tx) => {
      const [person] = await this.read(tx, id);
      if (!person) throw new NotFoundException();
      return { today: today(), person, deliveries: await this.equipment.history(tx, id) };
    });
  }

  async save(companyId: string, input: PersonInput, id?: string): Promise<string> {
    const [saved] = await this.database
      .withCompany(companyId, (tx) =>
        id
          ? tx.update(people).set(input).where(activePerson(id)).returning()
          : tx
              .insert(people)
              .values({ ...input, badgeCode: newBadgeCode() })
              .returning(),
      )
      .catch(explain('EMPLOYEE_NUMBER_TAKEN'));
    if (!saved) throw new NotFoundException();
    return saved.id;
  }

  /** All the rows or none. Someone already registered is updated, and keeps badge and history. */
  import(companyId: string, rows: ImportRow[]): Promise<ImportResult> {
    return this.database.withCompany(companyId, async (tx) => {
      const positions = await this.equipment.positionsByName(
        tx,
        rows.map((row) => row.position),
      );
      const saved = await tx
        .insert(people)
        .values(
          rows.map(({ position, ...row }) => ({
            ...row,
            positionId: positions.idOf(position),
            badgeCode: newBadgeCode(),
          })),
        )
        .onConflictDoUpdate({
          target: [people.companyId, people.employeeNumber],
          set: {
            name: sql`excluded.name`,
            positionId: sql`excluded.position_id`,
            size: sql`excluded.size`,
            active: true,
          },
        })
        // Postgres sets xmax only on rows that already existed.
        .returning({ created: sql<boolean>`xmax = 0` });
      const created = saved.filter((row) => row.created).length;
      return { created, updated: saved.length - created, newPositions: positions.created };
    });
  }

  async setPhoto(companyId: string, id: string, input: Buffer): Promise<void> {
    const { full, small } = await cleanPhoto(input);
    const photoId = randomUUID();
    const previous = await this.database.withCompany(companyId, async (tx) => {
      const [person] = await tx
        .select({ photoId: people.photoId })
        .from(people)
        .where(activePerson(id))
        .for('update');
      if (!person) throw new NotFoundException();
      const keys = photoKeys(companyId, photoId);
      await this.files.save(keys.full, full, 'image/jpeg');
      await this.files.save(keys.small, small, 'image/webp');
      await tx.update(people).set({ photoId }).where(eq(people.id, id));
      return person.photoId;
    });
    if (previous) await this.removePhoto(companyId, previous);
  }

  async photo(companyId: string, id: string, size: 'full' | 'small'): Promise<Buffer> {
    const [person] = await this.database.withCompany(companyId, (tx) =>
      tx.select({ photoId: people.photoId }).from(people).where(activePerson(id)),
    );
    if (!person?.photoId) throw new NotFoundException();
    return this.files.read(photoKeys(companyId, person.photoId)[size]);
  }

  async renewBadge(companyId: string, id: string): Promise<void> {
    const saved = await this.database.withCompany(companyId, (tx) =>
      tx
        .update(people)
        .set({ badgeCode: newBadgeCode() })
        .where(activePerson(id))
        .returning({ id: people.id }),
    );
    if (saved.length === 0) throw new NotFoundException();
  }

  /** The person stops working here: the photo goes, the signed deliveries stay. */
  async leave(companyId: string, id: string): Promise<void> {
    const photoId = await this.database.withCompany(companyId, async (tx) => {
      const [person] = await tx
        .select({ photoId: people.photoId })
        .from(people)
        .where(activePerson(id))
        .for('update');
      if (!person) throw new NotFoundException();
      await tx
        .update(people)
        .set({ active: false, photoId: null, badgeCode: newBadgeCode() })
        .where(eq(people.id, id));
      return person.photoId;
    });
    if (photoId) await this.removePhoto(companyId, photoId);
  }

  private async read(tx: Transaction, id?: string): Promise<People['people']> {
    const found = await tx
      .select()
      .from(people)
      .where(id ? activePerson(id) : eq(people.active, true))
      .orderBy(people.name);
    const positions = new Map((await this.equipment.positions(tx)).map((p) => [p.id, p]));
    const expirations = await this.equipment.expirations(tx, id);
    return found.map((person) => {
      const position = positions.get(person.positionId);
      const dates = expirations.get(person.id);
      return {
        id: person.id,
        employeeNumber: person.employeeNumber,
        name: person.name,
        size: person.size,
        badgeCode: person.badgeCode,
        photoId: person.photoId,
        position: { id: person.positionId, name: position?.name ?? '' },
        equipment: (position?.equipmentIds ?? []).map((equipmentId) => ({
          id: equipmentId,
          expiresOn: dates?.get(equipmentId) ?? null,
        })),
      };
    });
  }

  private removePhoto(companyId: string, photoId: string): Promise<void> {
    return this.files.remove(Object.values(photoKeys(companyId, photoId)));
  }
}

const activePerson = (id: string) => and(eq(people.id, id), eq(people.active, true));
