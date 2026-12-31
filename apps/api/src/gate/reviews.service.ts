import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  isOfStation,
  type PendingReview,
  REVIEW_DAYS,
  type Reviews,
  STATION_REASONS,
} from '@radarepp/schema';
import { and, desc, eq, gte, isNotNull, not, notExists, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { Database, type Transaction } from '../db/database.js';
import { PeopleService } from '../people/people.service.js';
import { today } from '../today.js';
import type { Phone } from './phones.service.js';
import { gateEntries, gatePhones, gateReviews } from './schema.js';
import { startOf } from './time.js';
import { TrainingService } from './training.service.js';

const DAY = 24 * 3_600_000;

/** Who a station stopped, until one person of the team looks at it. Once is enough for everybody. */
@Injectable()
export class ReviewsService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(TrainingService) private readonly training: TrainingService,
  ) {}

  list(companyId: string): Promise<Reviews> {
    return this.database.withCompany(companyId, async (tx) => {
      const waiting = await this.waiting(tx);
      const done = await tx
        .select({
          id: gateEntries.id,
          personId: gateEntries.personId,
          scannedAt: gateEntries.scannedAt,
          reasons: gateEntries.reasons,
          phone: gatePhones.name,
          by: gateReviews.reviewedBy,
          at: gateReviews.createdAt,
          wore: gateReviews.wore,
        })
        .from(gateReviews)
        .innerJoin(gateEntries, eq(gateEntries.id, gateReviews.entryId))
        .innerJoin(gatePhones, eq(gatePhones.id, gateEntries.phoneId))
        .where(gte(gateReviews.createdAt, startOf(today())))
        .orderBy(desc(gateReviews.createdAt));
      const ids = [...waiting, ...done].flatMap(({ personId }) => personId ?? []);
      const names = await this.people.names(tx, [...new Set(ids)]);
      const here = await this.people.stillHere(tx, [...new Set(ids)]);
      const show = ({ id, personId, scannedAt, reasons, phone }: Found) => ({
        id,
        person: { id: personId ?? '', name: names.get(personId ?? '') ?? '' },
        scannedAt: scannedAt.toISOString(),
        reasons,
        phone,
      });
      return {
        waiting: waiting.filter(({ personId }) => here.has(personId ?? '')).map(show),
        done: done.map((one) => ({
          ...show(one),
          by: one.by,
          at: one.at.toISOString(),
          wore: one.wore,
        })),
      };
    });
  }

  /** What the phone shows when this person arrives after the station said no. */
  of(companyId: string, personId: string): Promise<PendingReview> {
    return this.database.withCompany(companyId, async (tx) => {
      const [found] = await this.waiting(tx, eq(gateEntries.personId, personId));
      return { review: found ? { id: found.id, reasons: found.reasons } : null };
    });
  }

  /** The first one stays. Whoever comes later sees who did it. */
  async finish(companyId: string, by: string, id: string, wore: boolean): Promise<void> {
    await this.database.withCompany(companyId, async (tx) => {
      const [entry] = await tx
        .select({ passed: gateEntries.passed, reasons: gateEntries.reasons })
        .from(gateEntries)
        .where(eq(gateEntries.id, id));
      if (!entry || entry.passed || !entry.reasons.some(isOfStation)) throw new NotFoundException();
      const saved = await tx
        .insert(gateReviews)
        .values({ entryId: id, reviewedBy: by, wore })
        .onConflictDoNothing()
        .returning({ id: gateReviews.entryId });
      const unseen = entry.reasons.some(({ code }) => code === 'equipment_not_seen');
      if (saved.length > 0 && wore && unseen) await this.training.missed(tx, id);
    });
  }

  async finishFrom({ companyId, phoneId }: Phone, id: string, wore: boolean): Promise<void> {
    const name = await this.database.withCompany(companyId, async (tx) => {
      const [phone] = await tx
        .select({ name: gatePhones.name })
        .from(gatePhones)
        .where(eq(gatePhones.id, phoneId));
      return phone?.name ?? '';
    });
    await this.finish(companyId, name, id, wore);
  }

  /** Only the last scan of each person: passing later, or being checked with a phone, closes it. */
  private waiting(tx: Transaction, where?: SQL): Promise<Found[]> {
    const later = alias(gateEntries, 'later');
    const codes = sql.join(
      STATION_REASONS.map((code) => sql`${code}`),
      sql`, `,
    );
    return tx
      .select({
        id: gateEntries.id,
        personId: gateEntries.personId,
        scannedAt: gateEntries.scannedAt,
        reasons: gateEntries.reasons,
        phone: gatePhones.name,
      })
      .from(gateEntries)
      .innerJoin(gatePhones, eq(gatePhones.id, gateEntries.phoneId))
      .where(
        and(
          where,
          not(gateEntries.passed),
          isNotNull(gateEntries.personId),
          gte(gateEntries.scannedAt, new Date(Date.now() - REVIEW_DAYS * DAY)),
          sql`exists (select 1 from jsonb_array_elements(${gateEntries.reasons}) as one
            where one ->> 'code' in (${codes}))`,
          notExists(
            tx
              .select({ id: gateReviews.entryId })
              .from(gateReviews)
              .where(eq(gateReviews.entryId, gateEntries.id)),
          ),
          notExists(
            tx
              .select({ id: later.id })
              .from(later)
              .where(
                and(
                  eq(later.personId, gateEntries.personId),
                  sql`(${later.scannedAt}, ${later.id}) > (${gateEntries.scannedAt}, ${gateEntries.id})`,
                ),
              ),
          ),
        ),
      )
      .orderBy(desc(gateEntries.scannedAt));
  }
}

type Found = Pick<typeof gateEntries.$inferSelect, 'id' | 'personId' | 'scannedAt' | 'reasons'> & {
  phone: string;
};
