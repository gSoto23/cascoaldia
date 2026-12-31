import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { TRAINING_DAYS, type TrainingPermission, type TrainingPicture } from '@radarepp/schema';
import { count, eq, gte, inArray, lt, or } from 'drizzle-orm';
import { AdministrationService } from '../administration/administration.service.js';
import { Database, type Transaction } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { FilesService } from '../files/files.service.js';
import { cleanTraining } from '../files/images.js';
import { PeopleService } from '../people/people.service.js';
import { PinsService } from '../profile/pins.service.js';
import type { Phone } from './phones.service.js';
import { trainingPictures, trainingRefusals } from './schema.js';
import { StationService } from './station.service.js';

/** Enough to learn from a plant, not for a stolen station to fill the store. */
const MAX_A_DAY = 300;
const DAY = 24 * 3_600_000;
const HOUR = 3_600_000;
/** The most that the store erases at once. */
const BATCH = 1000;

export const trainingKey = (companyId: string, id: string) => `training/${companyId}/${id}.jpg`;

/**
 * Pictures where the model doubted or was wrong, to teach the next one. Only where the plant turned
 * it on, and only of who accepted the terms that say it.
 */
@Injectable()
export class TrainingService implements OnApplicationShutdown {
  private readonly logger = new Logger(TrainingService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(PinsService) private readonly pins: PinsService,
    @Inject(StationService) private readonly stations: StationService,
    @Inject(AdministrationService) private readonly administration: AdministrationService,
  ) {}

  /** Whose pictures can be kept today. */
  async allowed(tx: Transaction): Promise<Set<string>> {
    if (!(await this.stations.read(tx)).training) return new Set();
    const accepted = await this.pins.termsAccepted(tx);
    const refused = await tx.select({ id: trainingRefusals.personId }).from(trainingRefusals);
    for (const { id } of refused) accepted.delete(id);
    return accepted;
  }

  /** Sending it twice keeps it once. */
  async keep(
    { companyId }: Phone,
    personId: string,
    { id, why, saw }: TrainingPicture,
    input: Buffer,
  ): Promise<void> {
    const allowed = await this.database.withCompany(
      companyId,
      async (tx) =>
        (await this.allowed(tx)).has(personId) &&
        (await this.people.active(tx, personId)) !== undefined,
    );
    if (!allowed) throw new NotFoundException();
    const picture = await cleanTraining(input);
    await this.database.withCompany(companyId, async (tx) => {
      const since = new Date(Date.now() - DAY);
      if ((await tx.$count(trainingPictures, gte(trainingPictures.createdAt, since))) >= MAX_A_DAY)
        throw new HttpException('Too many pictures', HttpStatus.TOO_MANY_REQUESTS);
      const saved = await tx
        .insert(trainingPictures)
        .values({ id, personId, why, saw })
        .onConflictDoNothing()
        .returning({ id: trainingPictures.id });
      // Inside: without the file, the row is not kept.
      if (saved.length > 0)
        await this.files.save(trainingKey(companyId, id), picture, 'image/jpeg');
    });
  }

  /** Someone looked, and the equipment was there. */
  async missed(tx: Transaction, id: string): Promise<void> {
    await tx.update(trainingPictures).set({ why: 'missed' }).where(eq(trainingPictures.id, id));
  }

  total(companyId: string): Promise<number> {
    return this.database.withCompany(companyId, (tx) => tx.$count(trainingPictures));
  }

  permission(companyId: string, personId: string): Promise<TrainingPermission> {
    return this.database.withCompany(companyId, async (tx) => ({
      accepted: await this.pins.accepted(tx, personId),
      withdrawn: (await tx.$count(trainingRefusals, eq(trainingRefusals.personId, personId))) > 0,
      pictures: await tx.$count(trainingPictures, eq(trainingPictures.personId, personId)),
    }));
  }

  /** Taking it back also erases what was kept. */
  async setAllowed(companyId: string, personId: string, allowed: boolean): Promise<void> {
    await this.database.withCompany(companyId, async (tx) => {
      if (!(await this.people.active(tx, personId))) throw new NotFoundException();
      if (allowed) {
        await tx.delete(trainingRefusals).where(eq(trainingRefusals.personId, personId));
      } else {
        await tx.insert(trainingRefusals).values({ personId }).onConflictDoNothing();
      }
    });
    if (!allowed) await this.clean(companyId);
  }

  /** For the copy of their data. */
  async datesOf(tx: Transaction, personId: string): Promise<Date[]> {
    const found = await tx
      .select({ createdAt: trainingPictures.createdAt })
      .from(trainingPictures)
      .where(eq(trainingPictures.personId, personId))
      .orderBy(trainingPictures.createdAt);
    return found.map(({ createdAt }) => createdAt);
  }

  /** Every hour. Running it again repeats nothing. */
  start(): void {
    const work = () => {
      this.run().catch((error: unknown) => {
        this.logger.error('Old training pictures were not erased', describeError(error));
      });
    };
    work();
    this.timer = setInterval(work, HOUR);
  }

  async run(): Promise<void> {
    const { companies } = await this.administration.list();
    for (const { id } of companies) await this.clean(id);
  }

  /** The old ones, and those of who left or took the permission back. */
  async clean(companyId: string): Promise<void> {
    for (let found = BATCH; found === BATCH;) {
      found = await this.database.withCompany(companyId, async (tx) => {
        const owners = await tx
          .select({ id: trainingPictures.personId, pictures: count() })
          .from(trainingPictures)
          .groupBy(trainingPictures.personId);
        if (owners.length === 0) return 0;
        const here = await this.people.stillHere(
          tx,
          owners.map(({ id }) => id),
        );
        const gone = owners.map(({ id }) => id).filter((id) => !here.has(id));
        const refused = tx.select({ id: trainingRefusals.personId }).from(trainingRefusals);
        const old = await tx
          .select({ id: trainingPictures.id })
          .from(trainingPictures)
          .where(
            or(
              lt(trainingPictures.createdAt, new Date(Date.now() - TRAINING_DAYS * DAY)),
              inArray(trainingPictures.personId, gone),
              inArray(trainingPictures.personId, refused),
            ),
          )
          .limit(BATCH);
        if (old.length === 0) return 0;
        const ids = old.map(({ id }) => id);
        await tx.delete(trainingPictures).where(inArray(trainingPictures.id, ids));
        // Inside: if the store fails, the rows stay, and it is tried again.
        await this.files.remove(ids.map((id) => trainingKey(companyId, id)));
        return old.length;
      });
    }
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }
}
