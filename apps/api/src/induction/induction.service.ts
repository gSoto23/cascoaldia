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
  audienceSchema,
  type Conflict,
  type CourseContent,
  courseContentSchema,
  type CourseInput,
  type CourseKey,
  type CourseMaterial,
  type Courses,
  type ExamInput,
  type ExamResult,
  MAX_ATTEMPTS_A_DAY,
  type Range,
} from '@radarepp/schema';
import { and, desc, eq, gt, isNotNull, isNull, lt, type SQL, sql } from 'drizzle-orm';
import type { Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { explain } from '../db/errors.js';
import { dayOf, daysBetween, today } from '../today.js';
import { grade } from './exam.js';
import { MediaService } from './media.service.js';
import {
  courses,
  courseVersions,
  inductionAttempts,
  inductionCorrections,
  inductionLinks,
} from './schema.js';

const conflict = (code: Conflict['code']) => new ConflictException({ code } satisfies Conflict);

/** Courses and exams. It knows people only by id. */
@Injectable()
export class InductionService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

  inductions(companyId: string): Promise<Courses['courses']> {
    return this.database.withCompany(companyId, async (tx) =>
      (await this.lastVersions(tx)).flatMap((version) =>
        version.audience ? [{ audience: version.audience, ...published(version) }] : [],
      ),
    );
  }

  /** What was already answered keeps its version. Saving it without changes adds nothing. */
  async publish(
    { companyId, name }: Manager,
    key: CourseKey,
    { replaces, content }: CourseInput,
  ): Promise<void> {
    await this.database
      .withCompany(companyId, async (tx) => {
        const audience = audienceSchema.safeParse(key).data ?? null;
        const courseId = audience ? null : key;
        if (courseId) {
          const found = await tx.$count(
            courses,
            // Those of the library are not edited.
            and(eq(courses.id, courseId), eq(courses.active, true), isNull(courses.library)),
          );
          if (found === 0) throw new NotFoundException();
        }
        await this.media.check(tx, content);
        await this.addVersion(tx, { audience, courseId }, content, name, replaces);
      })
      .catch(explain('COURSE_CHANGED'));
  }

  /** `replaces` is the version it was written over, when someone wrote it. */
  async addVersion(
    tx: Transaction,
    { audience = null, courseId }: { audience?: Audience | null; courseId: string | null },
    content: CourseContent,
    publishedBy: string,
    replaces?: number,
  ): Promise<void> {
    const last = (await this.lastVersions(tx)).find(
      (one) => one.audience === audience && one.courseId === courseId,
    );
    const number = last?.number ?? 0;
    if (replaces !== undefined && number !== replaces) throw conflict('COURSE_CHANGED');
    // The database does not keep the order of the fields, and reading them again does.
    const same = (one: CourseContent) => JSON.stringify(courseContentSchema.parse(one));
    if (last && same(last.content) === same(content)) return;
    await tx
      .insert(courseVersions)
      .values({ audience, courseId, number: number + 1, content, publishedBy });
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
    const rows = await this.passed(tx, personId);
    // The longest one comes last, and stays.
    return new Map(rows.flatMap((row) => (row.courseId ? [] : [[row.personId, row.expiresOn]])));
  }

  /** The same for the other courses, by person and then by course. */
  async courseExpirations(tx: Transaction, personId?: string) {
    const result = new Map<string, Map<string, string>>();
    for (const row of await this.passed(tx, personId)) {
      if (!row.courseId) continue;
      const dates = result.get(row.personId) ?? new Map<string, string>();
      result.set(row.personId, dates.set(row.courseId, row.expiresOn));
    }
    return result;
  }

  /** What was passed and counts. The one that lasts longest comes last. */
  private async passed(tx: Transaction, personId?: string) {
    const rows = await tx
      .select({
        personId: inductionAttempts.personId,
        courseId: courseVersions.courseId,
        expiresOn: inductionAttempts.expiresOn,
      })
      .from(inductionAttempts)
      .innerJoin(courseVersions, eq(courseVersions.id, inductionAttempts.versionId))
      .leftJoin(inductionCorrections, eq(inductionCorrections.attemptId, inductionAttempts.id))
      .where(
        and(
          isNull(inductionCorrections.attemptId),
          isNotNull(inductionAttempts.expiresOn),
          personId ? eq(inductionAttempts.personId, personId) : undefined,
        ),
      )
      .orderBy(inductionAttempts.expiresOn);
    return rows.map((row) => ({ ...row, expiresOn: row.expiresOn ?? '' }));
  }

  async history(tx: Transaction, personId: string): Promise<Attempt[]> {
    const found = await this.attempts(tx, eq(inductionAttempts.personId, personId));
    return found.map((row) => describe(row));
  }

  /** What someone chose in each question, with the words of that day. */
  async answered(tx: Transaction, personId: string) {
    const found = await this.attempts(tx, eq(inductionAttempts.personId, personId));
    return found.map((row) => ({
      ...describe(row),
      answers: row.content.questions.map(({ text, options }, i) => ({
        question: text,
        chosen: options[row.answers[i] ?? -1] ?? '',
      })),
    }));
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
    { kind, courseIds }: { kind: Audience; courseIds: string[] },
    { id, versionId, answers }: ExamInput,
  ): Promise<ExamResult> {
    const [first] = await this.attempts(tx, eq(inductionAttempts.id, id));
    if (first) {
      if (first.personId !== personId) throw new BadRequestException();
      return grade(first.content, first.answers, first.takenOn);
    }
    // One exam of a person at a time, or many at once would pass the limit of the day.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${personId}, 0))`);
    const [version] = await tx
      .select()
      .from(courseVersions)
      .where(eq(courseVersions.id, versionId));
    const mine = version?.courseId
      ? courseIds.includes(version.courseId)
      : version?.audience === (await this.courseFor(tx, kind))?.audience;
    if (!version || !mine) throw new BadRequestException();
    if (await this.isOutdated(tx, version)) throw conflict('EXAM_CHANGED');
    if (answers.length !== version.content.questions.length) throw new BadRequestException();

    const day = today();
    const attempts = await this.attempts(
      tx,
      and(eq(inductionAttempts.personId, personId), eq(inductionAttempts.takenOn, day)),
    );
    const taken = attempts.filter((one) => one.courseId === version.courseId).length;
    if (taken >= MAX_ATTEMPTS_A_DAY) throw conflict('TOO_MANY_ATTEMPTS');
    const result = grade(version.content, answers, day);
    const { correct, expiresOn } = result;
    await tx
      .insert(inductionAttempts)
      .values({ id, personId, versionId, answers, correct, takenOn: day, expiresOn })
      .onConflictDoNothing();
    return result;
  }

  /** Someone may finish the version they opened, for a day after another one came out. */
  private async isOutdated(tx: Transaction, { audience, courseId, number }: Version) {
    const newer = await tx.$count(
      courseVersions,
      and(
        courseId
          ? eq(courseVersions.courseId, courseId)
          : eq(courseVersions.audience, audience ?? 'plant'),
        gt(courseVersions.number, number),
        lt(courseVersions.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
    return newer > 0;
  }

  /** What a person takes. Written field by field: the right answers never leave. */
  material({ id, companyId, content }: Version): CourseMaterial {
    return {
      versionId: id,
      lessons: this.media.withTickets(companyId, content.lessons),
      questions: content.questions.map(({ text, options }) => ({ text, options })),
      minCorrect: content.minCorrect,
    };
  }

  /** Of each induction and of each course. */
  lastVersions(tx: Transaction) {
    return tx
      .selectDistinctOn([courseVersions.audience, courseVersions.courseId])
      .from(courseVersions)
      .orderBy(courseVersions.audience, courseVersions.courseId, desc(courseVersions.number));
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
        courseId: courseVersions.courseId,
        courseName: courses.name,
        version: courseVersions.number,
        content: courseVersions.content,
        reason: inductionCorrections.reason,
        correctedBy: inductionCorrections.correctedBy,
      })
      .from(inductionAttempts)
      .innerJoin(courseVersions, eq(courseVersions.id, inductionAttempts.versionId))
      .leftJoin(courses, eq(courses.id, courseVersions.courseId))
      .leftJoin(inductionCorrections, eq(inductionCorrections.attemptId, inductionAttempts.id))
      .where(where)
      .orderBy(desc(inductionAttempts.createdAt))
      .limit(limit);
  }
}

type Version = typeof courseVersions.$inferSelect;

/** What the manager reads of a version. */
export const published = ({ number, createdAt, publishedBy, content }: Version) => ({
  number,
  publishedOn: dayOf(createdAt),
  publishedBy,
  content,
});

type Row = Awaited<ReturnType<InductionService['attempts']>>[number];

const describe = ({ reason, correctedBy, content, ...row }: Row): Attempt => ({
  id: row.id,
  course: row.courseId ? { id: row.courseId, name: row.courseName ?? '' } : null,
  takenOn: row.takenOn,
  version: row.version,
  correct: row.correct,
  total: content.questions.length,
  expiresOn: row.expiresOn,
  correction: reason !== null && correctedBy !== null ? { reason, correctedBy } : null,
});
