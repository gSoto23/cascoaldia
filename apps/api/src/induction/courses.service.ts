import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ExtraCourse, ExtraCourseInput, Person } from '@radarepp/schema';
import { and, eq } from 'drizzle-orm';
import { Database, type Transaction } from '../db/database.js';
import { explain } from '../db/errors.js';
import { InductionService, material, published } from './induction.service.js';
import { courses, personCourses, positionCourses } from './schema.js';

const activeCourse = (id: string) => and(eq(courses.id, id), eq(courses.active, true));

/** The courses besides the induction, and who takes them. */
@Injectable()
export class CoursesService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(InductionService) private readonly induction: InductionService,
  ) {}

  list(companyId: string): Promise<ExtraCourse[]> {
    return this.database.withCompany(companyId, async (tx) => {
      const versions = await this.versions(tx);
      const given = Map.groupBy(await tx.select().from(positionCourses), (row) => row.courseId);
      return (await this.active(tx)).map(({ id, name, required }) => {
        const version = versions.get(id);
        return {
          id,
          name,
          required,
          positionIds: (given.get(id) ?? []).map((row) => row.positionId),
          published: version ? published(version) : null,
        };
      });
    });
  }

  save(
    companyId: string,
    { positionIds, ...input }: ExtraCourseInput,
    id?: string,
  ): Promise<string> {
    return this.database
      .withCompany(companyId, async (tx) => {
        const [saved] = id
          ? await tx.update(courses).set(input).where(activeCourse(id)).returning()
          : await tx.insert(courses).values(input).returning();
        if (!saved) throw new NotFoundException();
        await tx.delete(positionCourses).where(eq(positionCourses.courseId, saved.id));
        const wanted = [...new Set(positionIds)];
        if (wanted.length > 0) {
          await tx
            .insert(positionCourses)
            .values(wanted.map((positionId) => ({ positionId, courseId: saved.id })));
        }
        return saved.id;
      })
      .catch(explain('NAME_TAKEN'));
  }

  /** The same choice, from the side of the position. */
  async setForPosition(companyId: string, positionId: string, courseIds: string[]): Promise<void> {
    await this.database
      .withCompany(companyId, async (tx) => {
        await tx.delete(positionCourses).where(eq(positionCourses.positionId, positionId));
        const wanted = [...new Set(courseIds)];
        if (wanted.length > 0) {
          await tx
            .insert(positionCourses)
            .values(wanted.map((courseId) => ({ positionId, courseId })));
        }
      })
      .catch(explain('NAME_TAKEN'));
  }

  /** Nobody is asked for it any more. What was answered stays. */
  async remove(companyId: string, id: string): Promise<void> {
    const saved = await this.database.withCompany(companyId, (tx) =>
      tx
        .update(courses)
        .set({ active: false })
        .where(activeCourse(id))
        .returning({ id: courses.id }),
    );
    if (saved.length === 0) throw new NotFoundException();
  }

  /** Inside the transaction that found the person. */
  async give(tx: Transaction, personId: string, courseId: string): Promise<void> {
    const found = await tx.$count(courses, activeCourse(courseId));
    if (found === 0) throw new BadRequestException();
    await tx.insert(personCourses).values({ personId, courseId }).onConflictDoNothing();
  }

  async take(tx: Transaction, personId: string, courseId: string): Promise<void> {
    await tx
      .delete(personCourses)
      .where(and(eq(personCourses.personId, personId), eq(personCourses.courseId, courseId)));
  }

  /** What each person has to take, by their position or by themselves. */
  async of(tx: Transaction, people: { id: string; positionId: string }[], personId?: string) {
    const versions = await this.versions(tx);
    const active = (await this.active(tx)).filter(({ id }) => versions.has(id));
    const byPosition = Map.groupBy(await tx.select().from(positionCourses), (r) => r.positionId);
    const byPerson = Map.groupBy(
      await tx
        .select()
        .from(personCourses)
        .where(personId ? eq(personCourses.personId, personId) : undefined),
      (row) => row.personId,
    );
    const dates = await this.induction.courseExpirations(tx, personId);
    return new Map<string, Person['courses']>(
      people.map((person) => {
        const own = new Set(byPerson.get(person.id)?.map((row) => row.courseId));
        const position = new Set(byPosition.get(person.positionId)?.map((row) => row.courseId));
        return [
          person.id,
          active
            .filter(({ id }) => own.has(id) || position.has(id))
            .map(({ id, name, required }) => ({
              id,
              name,
              required,
              own: own.has(id),
              expiresOn: dates.get(person.id)?.get(id) ?? null,
            })),
        ];
      }),
    );
  }

  /** What to read and answer in each one. */
  async materials(tx: Transaction) {
    return new Map([...(await this.versions(tx))].map(([id, one]) => [id, material(one)]));
  }

  private active(tx: Transaction) {
    return tx.select().from(courses).where(eq(courses.active, true)).orderBy(courses.name);
  }

  /** The last one of each course, by its id. */
  private async versions(tx: Transaction) {
    const last = await this.induction.lastVersions(tx);
    return new Map(last.flatMap((one) => (one.courseId ? [[one.courseId, one] as const] : [])));
  }
}
