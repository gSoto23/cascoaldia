import { Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { AttemptDetail, ExamInput, ExamResult, WorkerAccess } from '@radarepp/schema';
import { and, eq, gt } from 'drizzle-orm';
import { AccessService } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { newToken, readToken } from '../link-token.js';
import { PeopleService } from '../people/people.service.js';
import { dayOf, today } from '../today.js';
import { InductionService } from './induction.service.js';
import { inductionLinks } from './schema.js';

const LINK_DAYS = 7;

/** Who holds a link: one person of one company. */
export interface WorkerHolder {
  companyId: string;
  personId: string;
}

/** The personal link: what a person does without an account. */
@Injectable()
export class WorkerService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(InductionService) private readonly induction: InductionService,
    @Inject(AccessService) private readonly access: AccessService,
  ) {}

  /** A new link replaces the previous one, which stops working. */
  async createLink(companyId: string, personId: string) {
    const { token, tokenHash } = newToken(companyId);
    const link = { tokenHash, expiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000) };
    await this.database.withCompany(companyId, async (tx) => {
      if (!(await this.people.active(tx, personId))) throw new NotFoundException();
      await tx
        .insert(inductionLinks)
        .values({ personId, ...link })
        .onConflictDoUpdate({ target: inductionLinks.personId, set: link });
    });
    return { token, expiresOn: dayOf(link.expiresAt) };
  }

  async removeLink(companyId: string, personId: string): Promise<void> {
    await this.database.withCompany(companyId, (tx) =>
      tx.delete(inductionLinks).where(eq(inductionLinks.personId, personId)),
    );
  }

  async openLink(token: string): Promise<WorkerHolder> {
    const read = readToken(token);
    if (!read) throw new UnauthorizedException();
    const { companyId, tokenHash } = read;
    const [link] = await this.database.withCompany(companyId, (tx) =>
      tx
        .select({ personId: inductionLinks.personId })
        .from(inductionLinks)
        .where(
          and(eq(inductionLinks.tokenHash, tokenHash), gt(inductionLinks.expiresAt, new Date())),
        ),
    );
    if (!link) throw new UnauthorizedException();
    return { companyId, personId: link.personId };
  }

  /** Written field by field: the right answers never leave. */
  describe(holder: WorkerHolder): Promise<WorkerAccess> {
    return this.database.withCompany(holder.companyId, async (tx) => {
      const person = await this.holder(tx, holder);
      const plant = await this.access.company(tx);
      const course = await this.induction.courseFor(tx, person.kind);
      const expirations = await this.induction.expirations(tx, person.id);
      return {
        today: today(),
        plant: plant?.name ?? '',
        name: person.name,
        position: person.position,
        expiresOn: expirations.get(person.id) ?? null,
        course: course
          ? {
              versionId: course.id,
              lessons: course.content.lessons,
              questions: course.content.questions.map(({ text, options }) => ({ text, options })),
              minCorrect: course.content.minCorrect,
            }
          : null,
      };
    });
  }

  takeExam(holder: WorkerHolder, input: ExamInput): Promise<ExamResult> {
    return this.database.withCompany(holder.companyId, async (tx) => {
      const person = await this.holder(tx, holder);
      return this.induction.record(tx, person.id, person.kind, input);
    });
  }

  attempt(companyId: string, id: string): Promise<AttemptDetail> {
    return this.database.withCompany(companyId, async (tx) => {
      const { personId, ...attempt } = await this.induction.attempt(tx, id);
      const person = await this.people.active(tx, personId);
      if (!person) throw new NotFoundException();
      return { ...attempt, person: { id: person.id, name: person.name } };
    });
  }

  /** The link of someone who left stops working. */
  private async holder(tx: Transaction, { personId }: WorkerHolder) {
    const person = await this.people.active(tx, personId);
    if (!person) throw new UnauthorizedException();
    return person;
  }
}
