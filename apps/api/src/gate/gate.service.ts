import { Inject, Injectable } from '@nestjs/common';
import { TIME_ZONE } from '@radarepp/rules';
import {
  type Entries,
  type EntriesQuery,
  type EntryInput,
  type GateList,
  LIST_HOURS,
  PAGE,
  passedWithAlert,
  type Range,
} from '@radarepp/schema';
import { and, desc, eq, inArray, isNotNull, not, type SQL, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { ContractorsService } from '../contractors/contractors.service.js';
import { Database, type Transaction } from '../db/database.js';
import { EquipmentService } from '../equipment/equipment.service.js';
import { PeopleService } from '../people/people.service.js';
import { PinsService } from '../profile/pins.service.js';
import { today } from '../today.js';
import { FacesService } from './faces.service.js';
import { NoticesService } from './notices.service.js';
import type { Phone } from './phones.service.js';
import { gateEntries, gatePhones } from './schema.js';
import { StationService } from './station.service.js';
import { TrainingService } from './training.service.js';

const fingerprint = (code: string) => createHash('sha256').update(code).digest('hex');

@Injectable()
export class GateService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
    @Inject(ContractorsService) private readonly contractors: ContractorsService,
    @Inject(NoticesService) private readonly notices: NoticesService,
    @Inject(StationService) private readonly stations: StationService,
    @Inject(PinsService) private readonly pins: PinsService,
    @Inject(FacesService) private readonly faces: FacesService,
    @Inject(TrainingService) private readonly training: TrainingService,
  ) {}

  /** Written field by field: a phone can get lost. */
  async list(companyId: string): Promise<GateList> {
    // Before reading, so the list never looks newer than it is.
    const madeAt = new Date().toISOString();
    const [{ people }, { equipment }, { permits }, { station, faces, training }] =
      await Promise.all([
        this.people.list(companyId),
        this.equipment.catalog(companyId),
        this.contractors.permits(companyId),
        this.database.withCompany(companyId, async (tx) => ({
          station: await this.stations.read(tx),
          faces: await this.pins.facesAllowed(tx),
          training: await this.training.allowed(tx),
        })),
      ]);
    const items = new Map(equipment.map((item) => [item.id, item]));
    const permitsOf = Map.groupBy(permits, (permit) => permit.personId);
    return {
      madeAt,
      checks: station.checks,
      people: people.map((person) => {
        const own = permitsOf.get(person.id) ?? [];
        const contractor = person.kind === 'contractor';
        return {
          id: person.id,
          badge: fingerprint(person.badgeCode),
          name: person.name,
          detail:
            contractor && own.length > 0
              ? own.map((permit) => permit.contractor.name).join(', ')
              : person.position.name,
          photoId: person.photoId,
          inductionExpiresOn: person.inductionExpiresOn,
          courses: person.courses
            .filter((course) => course.required)
            .map(({ name, expiresOn }) => ({ name, expiresOn })),
          equipment: person.equipment.map(({ id, expiresOn }) => ({
            name: items.get(id)?.name ?? '',
            picture: items.get(id)?.picture ?? 'other',
            expiresOn,
          })),
          face: this.faces.ready && station.face && person.photoId !== null && faces.has(person.id),
          training: training.has(person.id),
          permits: contractor
            ? own.map(({ startsOn, endsOn, papers, onPayroll }) => ({
                startsOn,
                endsOn,
                papers,
                onPayroll,
              }))
            : null,
        };
      }),
    };
  }

  photo(companyId: string, photoId: string): Promise<Buffer> {
    return this.people.photoById(companyId, photoId);
  }

  /** What was already saved stays as it was. Nothing here may block the queue of a phone. */
  async record({ companyId, phoneId }: Phone, entries: EntryInput[]): Promise<void> {
    const saved = await this.database.withCompany(companyId, async (tx) => {
      const ids = entries.flatMap(({ personId }) => personId ?? []);
      const known = await this.people.names(tx, ids);
      const now = new Date();
      return tx
        .insert(gateEntries)
        .values(
          entries.map(({ personId, scannedAt, listMadeAt, ...entry }) => {
            const at = new Date(scannedAt);
            return {
              ...entry,
              phoneId,
              personId: personId && known.has(personId) ? personId : null,
              // A phone with a wrong clock does not write in the future.
              scannedAt: at > now ? now : at,
              listMadeAt: new Date(listMadeAt),
            };
          }),
        )
        .onConflictDoNothing()
        .returning();
    });
    for (const passed of [false, true]) {
      this.notices.tell(
        companyId,
        passed,
        saved.filter((entry) => (passed ? passedWithAlert(entry) : !entry.passed)),
      );
    }
  }

  entries(
    companyId: string,
    { day = today(), result, page: asked }: EntriesQuery,
  ): Promise<Entries> {
    const ofDay = scannedIn({ from: day, to: day });
    return this.database.withCompany(companyId, async (tx) => {
      const passed = await tx.$count(gateEntries, and(ofDay, gateEntries.passed));
      const stopped = await tx.$count(gateEntries, and(ofDay, not(gateEntries.passed)));
      const last = await tx
        .selectDistinctOn([gateEntries.personId], { passed: gateEntries.passed })
        .from(gateEntries)
        .where(and(ofDay, isNotNull(gateEntries.personId)))
        .orderBy(gateEntries.personId, desc(gateEntries.scannedAt));
      const found = { passed, stopped, all: passed + stopped }[result ?? 'all'];
      const page = Math.min(asked, Math.max(1, Math.ceil(found / PAGE)));
      const wanted = result && eq(gateEntries.passed, result === 'passed');
      return {
        today: today(),
        day,
        passed,
        stopped,
        stillStopped: last.filter((entry) => !entry.passed).length,
        page,
        entries: await this.read(tx, and(ofDay, wanted), PAGE, (page - 1) * PAGE),
      };
    });
  }

  /** What was scanned between two days, up to a number of entries. */
  scannedBetween(tx: Transaction, range: Range, limit: number) {
    return this.read(tx, scannedIn(range), limit);
  }

  scansOf(tx: Transaction, personIds: string[], limit: number) {
    return this.read(tx, inArray(gateEntries.personId, personIds), limit);
  }

  private async read(
    tx: Transaction,
    where: SQL | undefined,
    limit: number,
    offset = 0,
  ): Promise<Entries['entries']> {
    const found = await tx
      .select({
        id: gateEntries.id,
        scannedAt: gateEntries.scannedAt,
        arrivedAt: gateEntries.createdAt,
        listMadeAt: gateEntries.listMadeAt,
        passed: gateEntries.passed,
        reasons: gateEntries.reasons,
        personId: gateEntries.personId,
        phone: gatePhones.name,
      })
      .from(gateEntries)
      .innerJoin(gatePhones, eq(gatePhones.id, gateEntries.phoneId))
      .where(where)
      // With the id, two of the same moment never change places between pages.
      .orderBy(desc(gateEntries.scannedAt), gateEntries.id)
      .limit(limit)
      .offset(offset);
    const names = await this.people.names(tx, [
      ...new Set(found.flatMap(({ personId }) => personId ?? [])),
    ]);
    return found.map(({ scannedAt, arrivedAt, listMadeAt, personId, ...entry }) => ({
      ...entry,
      scannedAt: scannedAt.toISOString(),
      person: personId ? { id: personId, name: names.get(personId) ?? '' } : null,
      oldList: scannedAt.getTime() - listMadeAt.getTime() > LIST_HOURS * 3_600_000,
      late: arrivedAt.getTime() - scannedAt.getTime() > LIST_HOURS * 3_600_000,
    }));
  }
}

const startOf = (day: string) => sql`(${day}::timestamp at time zone ${TIME_ZONE})`;

const scannedIn = ({ from, to }: Range) =>
  and(
    sql`${gateEntries.scannedAt} >= ${startOf(from)}`,
    sql`${gateEntries.scannedAt} < ${startOf(to)} + interval '1 day'`,
  );
