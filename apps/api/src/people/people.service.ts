import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type BadgeOwner,
  type Badges,
  type CheckInput,
  type DeliveryInput,
  type Conflict,
  type Emergency,
  idNumberText,
  type ImportResult,
  type ImportRow,
  type People,
  type Person,
  type PersonDetail,
  type PersonInput,
  plain,
  type ReportPeople,
  type Sizes,
} from '@radarepp/schema';
import { and, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { explain } from '../db/errors.js';
import { EquipmentService } from '../equipment/equipment.service.js';
import { CoursesService } from '../induction/courses.service.js';
import { InductionService } from '../induction/induction.service.js';
import { FilesService } from '../files/files.service.js';
import { cleanPhoto } from '../files/images.js';
import { PinsService } from '../profile/pins.service.js';
import { today } from '../today.js';
import { photoKeys } from './photo-keys.js';
import { people } from './schema.js';

/** Says nothing about the person, and nobody can guess the next one. */
const newBadgeCode = () => randomBytes(16).toString('base64url');

/** Like a person sorts them: Óscar goes with the O, and not after the Z. */
const byName = sql`${people.name} collate "es-x-icu"`;

@Injectable()
export class PeopleService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
    @Inject(InductionService) private readonly induction: InductionService,
    @Inject(CoursesService) private readonly courses: CoursesService,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(PinsService) private readonly pins: PinsService,
  ) {}

  list(companyId: string): Promise<People> {
    return this.database.withCompany(companyId, async (tx) => ({
      today: today(),
      people: await this.read(tx, eq(people.active, true)),
    }));
  }

  /** Everyone's, without what a badge does not show. */
  badges(companyId: string): Promise<Badges> {
    return this.database.withCompany(companyId, async (tx) => {
      const found = await tx.select().from(people).where(eq(people.active, true)).orderBy(byName);
      const names = new Map((await this.equipment.positions(tx)).map((p) => [p.id, p.name]));
      return {
        people: found.map(({ id, name, kind, photoId, badgeCode, positionId }) => ({
          id,
          name,
          kind,
          photoId,
          badgeCode,
          position: names.get(positionId) ?? '',
        })),
      };
    });
  }

  async byBadge(companyId: string, code: string): Promise<BadgeOwner> {
    const [person] = await this.database.withCompany(companyId, (tx) =>
      tx
        .select({ id: people.id, name: people.name, kind: people.kind })
        .from(people)
        .where(and(eq(people.badgeCode, code), eq(people.active, true))),
    );
    return { owner: person ?? null };
  }

  detail({ companyId, role }: Manager, id: string): Promise<PersonDetail> {
    return this.database.withCompany(companyId, async (tx) => {
      const [person] = await this.read(tx, activePerson(id), id);
      if (!person) throw new NotFoundException();
      if (role !== 'safety') {
        return {
          today: today(),
          person: withoutPrivate(person),
          deliveries: [],
          exams: [],
          inductionLinkExpiresOn: null,
          hasPin: false,
        };
      }
      return {
        today: today(),
        person,
        deliveries: await this.equipment.history(tx, id),
        exams: await this.induction.history(tx, id),
        inductionLinkExpiresOn: await this.induction.linkExpiration(tx, id),
        hasPin: await this.pins.has(tx, id),
      };
    });
  }

  /** Adding someone who left brings the same person back, with their history. */
  async save(companyId: string, { emergency, ...data }: PersonInput, id?: string): Promise<string> {
    const input = { ...data, ...emergencyColumns(emergency) };
    const [saved] = await this.database
      .withCompany(companyId, (tx) =>
        id
          ? tx.update(people).set(input).where(activePerson(id)).returning()
          : tx
              .insert(people)
              .values({ ...input, badgeCode: newBadgeCode() })
              .onConflictDoUpdate({
                target: [people.companyId, people.idNumber],
                set: { ...input, kind: 'plant', active: true },
                setWhere: eq(people.active, false),
              })
              .returning(),
      )
      .catch(explain('ID_NUMBER_TAKEN'));
    if (!saved && !id) throw idNumberTaken();
    if (!saved) throw new NotFoundException();
    return saved.id;
  }

  /**
   * For whoever asked to join from the poster, inside that transaction. Someone who left comes
   * back with their history.
   */
  async join(
    tx: Transaction,
    person: { idNumber: string; name: string; positionId: string },
  ): Promise<string> {
    const positions = await this.equipment.positions(tx);
    if (!positions.some(({ id }) => id === person.positionId)) throw new NotFoundException();
    const [saved] = await tx
      .insert(people)
      .values({ ...person, badgeCode: newBadgeCode() })
      .onConflictDoUpdate({
        target: [people.companyId, people.idNumber],
        set: { ...person, kind: 'plant', active: true },
        setWhere: eq(people.active, false),
      })
      .returning({ id: people.id });
    if (!saved) throw idNumberTaken();
    return saved.id;
  }

  /**
   * For the contractors module, inside its own transaction. Creates the person, or gives the
   * position to whoever has that cédula. Refuses it for someone who works for the plant.
   */
  async placeContractor(
    tx: Transaction,
    person: { idNumber: string; name: string; positionId: string },
  ): Promise<{ id: string; cameBack: boolean }> {
    const [before] = await tx
      .select({ active: people.active })
      .from(people)
      .where(eq(people.idNumber, person.idNumber))
      .for('update');
    const [saved] = await tx
      .insert(people)
      .values({ ...person, kind: 'contractor', badgeCode: newBadgeCode() })
      .onConflictDoUpdate({
        target: [people.companyId, people.idNumber],
        set: { kind: 'contractor', positionId: person.positionId, active: true },
        setWhere: or(eq(people.kind, 'contractor'), eq(people.active, false)),
      })
      .returning({ id: people.id });
    if (!saved) throw idNumberTaken();
    return { id: saved.id, cameBack: before?.active === false };
  }

  /** Undefined when that is not an active contractor. */
  async moveContractor(tx: Transaction, id: string, positionId: string) {
    const [saved] = await tx
      .update(people)
      .set({ positionId })
      .where(and(activePerson(id), eq(people.kind, 'contractor')))
      .returning({ id: people.id });
    return saved?.id;
  }

  /** The plant's people sign for what they receive. */
  async deliverEquipment(manager: Manager, input: DeliveryInput): Promise<void> {
    await this.requireKind(manager.companyId, input.personId, 'plant');
    await this.equipment.deliver(manager, input);
  }

  /** Contractors bring their own equipment. */
  async checkEquipment(manager: Manager, id: string, input: CheckInput): Promise<void> {
    await this.requireKind(manager.companyId, id, 'contractor');
    await this.equipment.check(manager, id, input);
  }

  private async requireKind(companyId: string, id: string, kind: Person['kind']): Promise<void> {
    const [person] = await this.database.withCompany(companyId, (tx) =>
      tx.select({ kind: people.kind }).from(people).where(activePerson(id)),
    );
    if (!person) throw new NotFoundException();
    if (person.kind !== kind) throw new BadRequestException();
  }

  /** Someone still coming to the plant, inside the transaction of another module. */
  async active(tx: Transaction, id: string) {
    const [person] = await tx.select().from(people).where(activePerson(id));
    if (!person) return undefined;
    const position = (await this.equipment.positions(tx)).find((p) => p.id === person.positionId);
    const { kind, name, positionId } = person;
    return { id, kind, name, positionId, position: position?.name ?? '' };
  }

  /** Someone with a history, also after leaving. */
  async record(tx: Transaction, id: string) {
    const [person] = await this.read(tx, eq(people.id, id), id);
    if (!person) throw new NotFoundException();
    const [row] = await tx
      .select({
        active: people.active,
        photoRefused: people.photoRefused,
        createdAt: people.createdAt,
        leftOn: people.leftOn,
      })
      .from(people)
      .where(eq(people.id, id));
    if (!row) throw new NotFoundException();
    return { ...person, ...row };
  }

  async setEmergency(companyId: string, id: string, emergency: Emergency): Promise<void> {
    await this.database.withCompany(companyId, (tx) =>
      tx.update(people).set(emergencyColumns(emergency)).where(activePerson(id)),
    );
  }

  /** The others stay as they were. */
  async setSizes(tx: Transaction, id: string, sizes: Sizes): Promise<void> {
    await tx
      .update(people)
      .set({ sizes: sql`${people.sizes} || ${JSON.stringify(sizes)}::jsonb` })
      .where(activePerson(id));
  }

  async byIdNumber(tx: Transaction, idNumber: string): Promise<string | undefined> {
    const [person] = await tx
      .select({ id: people.id })
      .from(people)
      .where(and(eq(people.idNumber, idNumber), eq(people.active, true)));
    return person?.id;
  }

  /** Those still coming to the plant, by cédula. */
  async byIdNumbers(tx: Transaction, idNumbers: string[]) {
    const found = await tx
      .select({
        id: people.id,
        name: people.name,
        idNumber: people.idNumber,
        positionId: people.positionId,
      })
      .from(people)
      .where(and(inArray(people.idNumber, idNumbers), eq(people.active, true)));
    const names = new Map((await this.equipment.positions(tx)).map((p) => [p.id, p.name]));
    return new Map(
      found.map(({ id, name, idNumber, positionId }) => [
        idNumber,
        { id, name, position: names.get(positionId) ?? '' },
      ]),
    );
  }

  /** The first ones by that name or cédula, also of those who left. */
  withHistory(companyId: string, search: string, limit: number): Promise<ReportPeople> {
    const wanted = plain(search);
    return this.database.withCompany(companyId, async (tx) => {
      const found = (await tx.select().from(people).orderBy(byName)).filter(
        (one) => wanted && plain(`${one.name} ${idNumberText(one.idNumber)}`).includes(wanted),
      );
      const names = new Map((await this.equipment.positions(tx)).map((p) => [p.id, p.name]));
      return {
        found: found.length,
        people: found.slice(0, limit).map(({ id, name, positionId, idNumber, active }) => ({
          id,
          name,
          position: names.get(positionId) ?? '',
          idNumber,
          active,
        })),
      };
    });
  }

  /** By id, also of those who left. The ids of another company are not there. */
  async names(tx: Transaction, ids: string[]): Promise<Map<string, string>> {
    const found = await tx
      .select({ id: people.id, name: people.name })
      .from(people)
      .where(inArray(people.id, ids));
    return new Map(found.map((person) => [person.id, person.name]));
  }

  /** Which of these did not leave. */
  async stillHere(tx: Transaction, ids: string[]): Promise<Set<string>> {
    const found = await tx
      .select({ id: people.id })
      .from(people)
      .where(and(inArray(people.id, ids), eq(people.active, true)));
    return new Set(found.map(({ id }) => id));
  }

  /** Name and kind by id, also of those who left. */
  async kinds(tx: Transaction, ids: string[]) {
    const found = await tx
      .select({ id: people.id, name: people.name, kind: people.kind })
      .from(people)
      .where(inArray(people.id, ids));
    return new Map(found.map((person) => [person.id, person]));
  }

  /** Also of those who left. Only for the copy of the whole account. */
  async allNames(tx: Transaction): Promise<Map<string, string>> {
    const found = await tx.select({ id: people.id, name: people.name }).from(people);
    return new Map(found.map(({ id, name }) => [id, name]));
  }

  /** The small one, by its own id: a phone asks only for those it does not have. */
  async photoById(companyId: string, photoId: string): Promise<Buffer> {
    const found = await this.database.withCompany(companyId, (tx) =>
      tx.$count(people, and(eq(people.photoId, photoId), eq(people.active, true))),
    );
    if (found === 0) throw new NotFoundException();
    return this.files.read(photoKeys(companyId, photoId).small);
  }

  /** Contractor people still coming to the plant, by id. */
  async activeContractors(tx: Transaction): Promise<Map<string, string>> {
    const found = await tx
      .select({ id: people.id, name: people.name })
      .from(people)
      .where(and(eq(people.kind, 'contractor'), eq(people.active, true)));
    return new Map(found.map((person) => [person.id, person.name]));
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
          rows.map(({ position, emergency, ...row }) => ({
            ...row,
            ...emergencyColumns(emergency),
            positionId: positions.idOf(position),
            badgeCode: newBadgeCode(),
          })),
        )
        .onConflictDoUpdate({
          target: [people.companyId, people.idNumber],
          set: {
            name: sql`excluded.name`,
            positionId: sql`excluded.position_id`,
            sizes: sql`${people.sizes} || excluded.sizes`,
            kind: 'plant',
            emergencyName: sql`coalesce(excluded.emergency_name, ${people.emergencyName})`,
            emergencyPhone: sql`coalesce(excluded.emergency_phone, ${people.emergencyPhone})`,
            active: true,
          },
        })
        // Postgres sets xmax only on rows that already existed.
        .returning({ created: sql<boolean>`xmax = 0` });
      const created = saved.filter((row) => row.created).length;
      return { created, updated: saved.length - created, newPositions: positions.created };
    });
  }

  /** The manager's own choice. It leaves nothing waiting. */
  async setPhoto(companyId: string, id: string, input: Buffer): Promise<void> {
    await this.changePhotos(companyId, id, async () => ({
      photoId: await this.savePhoto(companyId, input),
      proposedPhotoId: null,
      photoRefused: false,
    }));
  }

  /** From the person. Another one takes the place of the one that was waiting. */
  async proposePhoto(companyId: string, id: string, input: Buffer): Promise<void> {
    await this.changePhotos(companyId, id, async () => ({
      proposedPhotoId: await this.savePhoto(companyId, input),
      photoRefused: false,
    }));
  }

  /** With the id of the one the manager saw: the person may have sent another meanwhile. */
  async reviewPhoto(companyId: string, id: string, photoId: string, good: boolean): Promise<void> {
    await this.changePhotos(companyId, id, (person) => {
      if (person.proposedPhotoId !== photoId) throw new NotFoundException();
      return {
        proposedPhotoId: null,
        photoRefused: !good,
        ...(good ? { photoId } : {}),
      };
    });
  }

  async proposedPhoto(companyId: string, id: string, photoId: string): Promise<Buffer> {
    const found = await this.database.withCompany(companyId, (tx) =>
      tx.$count(people, and(activePerson(id), eq(people.proposedPhotoId, photoId))),
    );
    if (found === 0) throw new NotFoundException();
    return this.files.read(photoKeys(companyId, photoId).full);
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
    await this.changePhotos(companyId, id, async (_, tx) => {
      await this.pins.close(tx, id);
      // If they come back, they are asked again.
      await this.pins.allowFace(tx, id, false);
      await this.induction.removeLink(tx, id);
      return {
        active: false,
        leftOn: today(),
        emergencyName: null,
        emergencyPhone: null,
        photoId: null,
        proposedPhotoId: null,
        photoRefused: false,
        badgeCode: newBadgeCode(),
      };
    });
  }

  private async savePhoto(companyId: string, input: Buffer): Promise<string> {
    const { full, small } = await cleanPhoto(input);
    const photoId = randomUUID();
    const keys = photoKeys(companyId, photoId);
    await this.files.save(keys.full, full, 'image/jpeg');
    await this.files.save(keys.small, small, 'image/webp');
    return photoId;
  }

  /** Changes someone still here, and then removes the files nobody uses any more. */
  private async changePhotos(
    companyId: string,
    id: string,
    change: (
      person: typeof people.$inferSelect,
      tx: Transaction,
    ) => Partial<typeof people.$inferInsert> | Promise<Partial<typeof people.$inferInsert>>,
  ): Promise<void> {
    const unused = await this.database.withCompany(companyId, async (tx) => {
      const [before] = await tx.select().from(people).where(activePerson(id)).for('update');
      if (!before) throw new NotFoundException();
      const after = { ...before, ...(await change(before, tx)) };
      await tx.update(people).set(after).where(eq(people.id, id));
      return [before.photoId, before.proposedPhotoId].filter(
        (old) => old !== null && old !== after.photoId && old !== after.proposedPhotoId,
      );
    });
    for (const old of unused) if (old) await this.removePhoto(companyId, old);
  }

  private async read(tx: Transaction, where?: SQL, id?: string): Promise<People['people']> {
    const found = await tx.select().from(people).where(where).orderBy(byName);
    const positions = new Map((await this.equipment.positions(tx)).map((p) => [p.id, p]));
    const expirations = await this.equipment.expirations(tx, id);
    const inductions = await this.induction.expirations(tx, id);
    const courses = await this.courses.of(tx, found, id);
    return found.map((person) => {
      const position = positions.get(person.positionId);
      const dates = expirations.get(person.id);
      return {
        id: person.id,
        kind: person.kind,
        idNumber: person.idNumber,
        name: person.name,
        sizes: person.sizes,
        emergency:
          person.emergencyName && person.emergencyPhone
            ? { name: person.emergencyName, phone: person.emergencyPhone }
            : null,
        badgeCode: person.badgeCode,
        photoId: person.photoId,
        proposedPhotoId: person.proposedPhotoId,
        position: { id: person.positionId, name: position?.name ?? '' },
        equipment: (position?.equipmentIds ?? []).map((equipmentId) => ({
          id: equipmentId,
          expiresOn: dates?.get(equipmentId) ?? null,
        })),
        inductionExpiresOn: inductions.get(person.id) ?? null,
        courses: courses.get(person.id) ?? [],
      };
    });
  }

  private removePhoto(companyId: string, photoId: string): Promise<void> {
    return this.files.remove(Object.values(photoKeys(companyId, photoId)));
  }
}

/** The warehouse hands over equipment: emergencies, courses and the badge are not for them. */
export const withoutPrivate = (person: Person): Person => ({
  ...person,
  emergency: null,
  badgeCode: '',
  inductionExpiresOn: null,
  courses: [],
  proposedPhotoId: null,
});

const emergencyColumns = (emergency: Emergency | null) => ({
  emergencyName: emergency?.name ?? null,
  emergencyPhone: emergency?.phone ?? null,
});

const idNumberTaken = () => new ConflictException({ code: 'ID_NUMBER_TAKEN' } satisfies Conflict);

const activePerson = (id: string) => and(eq(people.id, id), eq(people.active, true));
