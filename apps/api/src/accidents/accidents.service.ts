import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AccidentDetail,
  type AccidentFollow,
  type AccidentInput,
  type Accidents,
  type AccidentSettings,
  type AccidentStudy,
  type AccidentSummary,
  type Conflict,
  daysUntil,
  type Injury,
  INSURER_DAYS,
} from '@radarepp/schema';
import { and, desc, eq, isNull, type SQL } from 'drizzle-orm';
import type { Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { PeopleService } from '../people/people.service.js';
import { addDays, addWorkingDays, dayOf, today } from '../today.js';
import { accidents, accidentSettings } from './schema.js';

export type Row = typeof accidents.$inferSelect;
type Person = Awaited<ReturnType<PeopleService['record']>>;

const NO_SETTINGS: AccidentSettings = {
  countingFrom: null,
  policy: '',
  workplace: '',
  email: '',
  phone: '',
  representative: '',
};

/** The accidents of a plant, and how long it has been without them. */
@Injectable()
export class AccidentsService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
  ) {}

  list(companyId: string): Promise<Accidents> {
    return this.database.withCompany(companyId, async (tx) => {
      const day = today();
      const found = await this.read(tx);
      const { countingFrom } = await this.settings(tx);
      const hurt = await this.hurt(tx, found);
      // On the way to work or home they are counted apart, as the ILO asks.
      const counted = found.filter(
        (one) => !one.voidedBy && one.personId && one.place !== 'commute',
      );
      return {
        today: day,
        days: since(countingFrom, counted, day),
        daysWithoutLeave: since(
          countingFrom,
          counted.filter((one) => one.fatal || one.stoppedOn),
          day,
        ),
        accidents: found.map((one) => summary(one, hurt.get(one.personId ?? ''), day)),
      };
    });
  }

  one(companyId: string, id: string): Promise<AccidentDetail> {
    return this.database.withCompany(companyId, async (tx) => {
      const { row, person } = await this.whole(tx, id);
      const day = today();
      return {
        today: day,
        accident: facts(row),
        summary: summary(row, person, day),
        contractor: person?.kind === 'contractor',
        follow: {
          stoppedOn: row.stoppedOn,
          returnedOn: row.returnedOn,
          reportedOn: row.reportedOn,
          caseNumber: row.caseNumber,
        },
        study: row.study,
        registeredBy: row.registeredBy,
        registeredOn: dayOf(row.createdAt),
        voided: row.voidedBy ? { by: row.voidedBy, reason: row.voidReason ?? '' } : null,
      };
    });
  }

  /** Inside the transaction of a report. */
  async whole(tx: Transaction, id: string): Promise<{ row: Row; person: Person | undefined }> {
    const [row] = await this.read(tx, eq(accidents.id, id));
    if (!row) throw new NotFoundException();
    return { row, person: row.personId ? await this.people.record(tx, row.personId) : undefined };
  }

  /** Everything written, also what does not count, from the last one. */
  read(tx: Transaction, where?: SQL): Promise<Row[]> {
    return tx
      .select()
      .from(accidents)
      .where(where)
      .orderBy(desc(accidents.occurredOn), desc(accidents.occurredAt), accidents.id);
  }

  /** For the copy of their data, inside its transaction. */
  of(tx: Transaction, personId: string): Promise<Row[]> {
    return this.read(tx, eq(accidents.personId, personId));
  }

  /** The id is chosen by the browser, so sending it twice saves it once. */
  async save({ companyId, name }: Manager, id: string, input: AccidentInput): Promise<void> {
    const { injury, ...rest } = input;
    if (input.occurredOn > today()) throw new BadRequestException();
    const values = {
      ...rest,
      route: input.place === 'commute' ? input.route : '',
      ...hurtBy(injury),
    };
    await this.database.withCompany(companyId, async (tx) => {
      if (injury && !(await this.people.names(tx, [injury.personId])).size) {
        throw new BadRequestException();
      }
      const added = await tx
        .insert(accidents)
        .values({ id, ...values, registeredBy: name })
        .onConflictDoNothing()
        .returning({ id: accidents.id });
      if (added.length > 0) return;
      const { row } = await this.whole(tx, id);
      // The days without working go after the accident, and are of who was hurt.
      const { stoppedOn, reportedOn } = row;
      if ([stoppedOn, reportedOn].some((day) => day && (!injury || day < input.occurredOn))) {
        throw new ConflictException({ code: 'ACCIDENT_FOLLOWED' } satisfies Conflict);
      }
      await this.change(tx, id, values);
    });
  }

  async follow({ companyId }: Manager, id: string, input: AccidentFollow): Promise<void> {
    const day = today();
    const { stoppedOn, returnedOn, reportedOn } = input;
    await this.database.withCompany(companyId, async (tx) => {
      const { row } = await this.whole(tx, id);
      const written = [stoppedOn, returnedOn, reportedOn].filter((one) => one !== null);
      if (!row.personId || written.some((one) => one < row.occurredOn || one > day)) {
        throw new BadRequestException();
      }
      await this.change(tx, id, input);
    });
  }

  async study({ companyId }: Manager, id: string, study: AccidentStudy): Promise<void> {
    await this.database.withCompany(companyId, (tx) => this.change(tx, id, { study }));
  }

  /** It stays written, and stops counting. */
  async void({ companyId, name }: Manager, id: string, voidReason: string): Promise<void> {
    await this.database.withCompany(companyId, (tx) =>
      this.change(tx, id, { voidedBy: name, voidReason }),
    );
  }

  ownSettings(companyId: string): Promise<AccidentSettings> {
    return this.database.withCompany(companyId, (tx) => this.settings(tx));
  }

  async settings(tx: Transaction): Promise<AccidentSettings> {
    const [saved] = await tx.select().from(accidentSettings);
    if (!saved) return NO_SETTINGS;
    const { countingFrom, policy, workplace, email, phone, representative } = saved;
    return { countingFrom, policy, workplace, email, phone, representative };
  }

  async saveSettings(companyId: string, input: AccidentSettings): Promise<void> {
    if (input.countingFrom && input.countingFrom > today()) throw new BadRequestException();
    await this.database.withCompany(companyId, (tx) =>
      tx
        .insert(accidentSettings)
        .values(input)
        .onConflictDoUpdate({ target: accidentSettings.companyId, set: input }),
    );
  }

  private async change(
    tx: Transaction,
    id: string,
    change: Partial<typeof accidents.$inferInsert>,
  ): Promise<void> {
    const saved = await tx
      .update(accidents)
      .set(change)
      .where(and(eq(accidents.id, id), isNull(accidents.voidedBy)))
      .returning({ id: accidents.id });
    if (saved.length === 0) throw new NotFoundException();
  }

  private async hurt(tx: Transaction, found: Row[]) {
    const ids = new Set(found.flatMap(({ personId }) => (personId ? [personId] : [])));
    return this.people.kinds(tx, [...ids]);
  }
}

const daysBetween = (from: string, to: string) => daysUntil(to, from);

/** Null when there is no day to count from. */
function since(countingFrom: string | null, counted: Row[], day: string): number | null {
  const last = [countingFrom ?? '', ...counted.map((one) => one.occurredOn)].sort().at(-1);
  return last ? daysBetween(last, day) : null;
}

/** The day of the accident does not count, and neither does the one they came back. */
export function lostDays(row: Row, day: string): number {
  if (!row.stoppedOn || row.fatal) return 0;
  const next = addDays(row.occurredOn, 1);
  const first = row.stoppedOn > next ? row.stoppedOn : next;
  return Math.max(0, daysBetween(first, row.returnedOn ?? addDays(day, 1)));
}

export function summary(
  row: Row,
  person: Pick<Person, 'name' | 'kind'> | undefined,
  day: string,
): AccidentSummary {
  const counts = !row.voidedBy;
  const left = row.study?.actions.filter((one) => !one.done).map((one) => one.dueOn) ?? [];
  return {
    id: row.id,
    occurredOn: row.occurredOn,
    where: row.where,
    person: person?.name ?? null,
    commute: row.place === 'commute',
    // The one of a contractor is told by their own company.
    insurerDueOn:
      counts && person?.kind === 'plant' && !row.reportedOn
        ? addWorkingDays(row.occurredOn, INSURER_DAYS)
        : null,
    studied: row.study !== null,
    actionDueOn: (counts && left.sort()[0]) || null,
    away: counts && row.stoppedOn !== null && !row.returnedOn && !row.fatal,
    lostDays: lostDays(row, day),
    voided: !counts,
  };
}

function facts(row: Row): AccidentInput {
  const { personId, form, agent, trauma, bodyParts, injuryDetail, firstAid, fatal } = row;
  return {
    occurredOn: row.occurredOn,
    occurredAt: row.occurredAt,
    shift: row.shift,
    place: row.place,
    where: row.where,
    route: row.route,
    activity: row.activity,
    story: row.story,
    equipment: row.equipment,
    witnesses: row.witnesses,
    injury:
      personId && form && agent && trauma && bodyParts
        ? {
            personId,
            form,
            agent,
            trauma,
            bodyParts,
            detail: injuryDetail ?? '',
            firstAid: firstAid ?? '',
            fatal,
          }
        : null,
  };
}

const hurtBy = (injury: Injury | null) => ({
  personId: injury?.personId ?? null,
  form: injury?.form ?? null,
  agent: injury?.agent ?? null,
  trauma: injury?.trauma ?? null,
  bodyParts: injury?.bodyParts ?? null,
  injuryDetail: injury?.detail ?? null,
  firstAid: injury?.firstAid ?? null,
  fatal: injury?.fatal ?? false,
});
