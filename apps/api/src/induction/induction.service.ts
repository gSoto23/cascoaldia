import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type Attempt,
  type Audience,
  type Conflict,
  courseContentSchema,
  type CourseInput,
  type Courses,
  type ExamInput,
  type ExamResult,
  type Range,
} from '@radarepp/schema';
import { and, desc, eq, gt, isNotNull, isNull, type SQL } from 'drizzle-orm';
import type { Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { explain } from '../db/errors.js';
import { dayOf, daysBetween, today } from '../today.js';
import { grade } from './exam.js';
import {
  courseVersions,
  inductionAttempts,
  inductionCorrections,
  inductionLinks,
} from './schema.js';

/** A link must not let anyone fill the database. */
const MAX_ATTEMPTS_A_DAY = 10;

const conflict = (code: Conflict['code']) => new ConflictException({ code } satisfies Conflict);

/** Courses and exams. It knows people only by id. */
@Injectable()
export class InductionService {
  constructor(@Inject(Database) private readonly database: Database) {}

  courses(companyId: string): Promise<Courses> {
    return this.database.withCompany(companyId, async (tx) => ({
      courses: (await this.lastVersions(tx)).map(({ createdAt, ...version }) => ({
        audience: version.audience,
        number: version.number,
        publishedOn: dayOf(createdAt),
        publishedBy: version.publishedBy,
        content: version.content,
      })),
    }));
  }

  /** What was already answered keeps its version. Saving it without changes adds nothing. */
  async publish(
    { companyId, name }: Manager,
    audience: Audience,
    { replaces, content }: CourseInput,
  ): Promise<void> {
    await this.database
      .withCompany(companyId, async (tx) => {
        const last = (await this.lastVersions(tx)).find((one) => one.audience === audience);
        if ((last?.number ?? 0) !== replaces) throw conflict('COURSE_CHANGED');
        // The database does not keep the order of the fields, and reading them again does.
        const before = last && courseContentSchema.parse(last.content);
        if (JSON.stringify(before) === JSON.stringify(content)) return;
        await tx
          .insert(courseVersions)
          .values({ audience, number: replaces + 1, content, publishedBy: name });
      })
      .catch(explain('COURSE_CHANGED'));
  }

  /** The course someone has to take today. */
  async courseFor(tx: Transaction, audience: Audience) {
    const last = await this.lastVersions(tx);
    return (
      last.find((one) => one.audience === audience) ?? last.find((one) => one.audience === 'plant')
    );
  }

  /** Until when each person's induction is good. */
  async expirations(tx: Transaction, personId?: string): Promise<Map<string, string>> {
    const rows = await tx
      .select({ personId: inductionAttempts.personId, expiresOn: inductionAttempts.expiresOn })
      .from(inductionAttempts)
      .leftJoin(inductionCorrections, eq(inductionCorrections.attemptId, inductionAttempts.id))
      .where(
        and(
          isNull(inductionCorrections.attemptId),
          isNotNull(inductionAttempts.expiresOn),
          personId ? eq(inductionAttempts.personId, personId) : undefined,
        ),
      )
      .orderBy(inductionAttempts.expiresOn);
    // The longest one comes last, and stays.
    return new Map(rows.map((row) => [row.personId, row.expiresOn ?? '']));
  }

  async history(tx: Transaction, personId: string): Promise<Attempt[]> {
    const found = await this.attempts(tx, eq(inductionAttempts.personId, personId));
    return found.map((row) => describe(row));
  }

  /** The exams of everyone between two days, up to a number of them. */
  async takenBetween(tx: Transaction, range: Range, limit: number) {
    const found = await this.attempts(tx, daysBetween(inductionAttempts.takenOn, range), limit);
    return found.map((row) => ({ ...describe(row), personId: row.personId }));
  }

  async removeLink(tx: Transaction, personId: string): Promise<void> {
    await tx.delete(inductionLinks).where(eq(inductionLinks.personId, personId));
  }

  /** Until when the personal link of someone works, if there is one. */
  async linkExpiration(tx: Transaction, personId: string): Promise<string | null> {
    const [link] = await tx
      .select({ expiresAt: inductionLinks.expiresAt })
      .from(inductionLinks)
      .where(and(eq(inductionLinks.personId, personId), gt(inductionLinks.expiresAt, new Date())));
    return link ? dayOf(link.expiresAt) : null;
  }

  /** The exact version that was answered. */
  async attempt(tx: Transaction, id: string) {
    const [found] = await this.attempts(tx, eq(inductionAttempts.id, id));
    if (!found) throw new NotFoundException();
    return {
      ...describe(found),
      personId: found.personId,
      questions: found.content.questions.map((question, i) => ({
        ...question,
        chosen: found.answers[i] ?? -1,
      })),
    };
  }

  async correct(manager: Manager, attemptId: string, reason: string): Promise<void> {
    await this.database.withCompany(manager.companyId, async (tx) => {
      const [found] = await tx
        .select({ id: inductionAttempts.id })
        .from(inductionAttempts)
        .where(eq(inductionAttempts.id, attemptId));
      if (!found) throw new NotFoundException();
      await tx
        .insert(inductionCorrections)
        .values({ attemptId, reason, correctedBy: manager.name })
        .onConflictDoNothing();
    });
  }

  /** Grades what the phone sent. Sent again after losing the answer, the first one stands. */
  async record(
    tx: Transaction,
    personId: string,
    audience: Audience,
    { id, versionId, answers }: ExamInput,
  ): Promise<ExamResult> {
    const [first] = await this.attempts(tx, eq(inductionAttempts.id, id));
    if (first) {
      if (first.personId !== personId) throw new BadRequestException();
      return grade(first.content, first.answers, first.takenOn);
    }
    // Someone may finish the version they opened, even if another one came out meanwhile.
    const [version] = await tx
      .select()
      .from(courseVersions)
      .where(eq(courseVersions.id, versionId));
    const current = await this.courseFor(tx, audience);
    if (!version || version.audience !== current?.audience) throw new BadRequestException();
    if (answers.length !== version.content.questions.length) throw new BadRequestException();

    const day = today();
    const taken = await tx.$count(
      inductionAttempts,
      and(eq(inductionAttempts.personId, personId), eq(inductionAttempts.takenOn, day)),
    );
    if (taken >= MAX_ATTEMPTS_A_DAY) throw conflict('TOO_MANY_ATTEMPTS');
    const result = grade(version.content, answers, day);
    const { correct, expiresOn } = result;
    await tx
      .insert(inductionAttempts)
      .values({ id, personId, versionId, answers, correct, takenOn: day, expiresOn })
      .onConflictDoNothing();
    return result;
  }

  private lastVersions(tx: Transaction) {
    return tx
      .selectDistinctOn([courseVersions.audience])
      .from(courseVersions)
      .orderBy(courseVersions.audience, desc(courseVersions.number));
  }

  private attempts(tx: Transaction, where?: SQL, limit = 100_000) {
    return tx
      .select({
        id: inductionAttempts.id,
        personId: inductionAttempts.personId,
        answers: inductionAttempts.answers,
        correct: inductionAttempts.correct,
        takenOn: inductionAttempts.takenOn,
        expiresOn: inductionAttempts.expiresOn,
        version: courseVersions.number,
        content: courseVersions.content,
        reason: inductionCorrections.reason,
        correctedBy: inductionCorrections.correctedBy,
      })
      .from(inductionAttempts)
      .innerJoin(courseVersions, eq(courseVersions.id, inductionAttempts.versionId))
      .leftJoin(inductionCorrections, eq(inductionCorrections.attemptId, inductionAttempts.id))
      .where(where)
      .orderBy(desc(inductionAttempts.createdAt))
      .limit(limit);
  }
}

type Row = Awaited<ReturnType<InductionService['attempts']>>[number];

const describe = ({ reason, correctedBy, content, ...row }: Row): Attempt => ({
  id: row.id,
  takenOn: row.takenOn,
  version: row.version,
  correct: row.correct,
  total: content.questions.length,
  expiresOn: row.expiresOn,
  correction: reason !== null && correctedBy !== null ? { reason, correctedBy } : null,
});
