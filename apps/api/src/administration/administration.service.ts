import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type {
  Companies,
  CompanyInput,
  Conflict,
  ManagerInput,
  ManagerList,
  Managers,
  Role,
} from '@radarepp/schema';
import { and, eq, exists, inArray, type SQL } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { AccessService } from '../access/access.service.js';
import { account, companies, managers, user } from '../access/schema.js';
import { describeError, explain } from '../db/errors.js';
import { ENV, type Env } from '../env.js';
import { openPool } from '../db/pool.js';
import { dayOf } from '../today.js';

/** Client companies and who enters. Its role, `radarepp_admin`, cannot read what a company keeps. */
@Injectable()
export class AdministrationService implements OnApplicationShutdown {
  private readonly logger = new Logger(AdministrationService.name);
  private readonly pool: pg.Pool;
  private readonly db: NodePgDatabase;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(AccessService) private readonly access: AccessService,
  ) {
    this.pool = openPool(env.ADMIN_DATABASE_URL, 2);
    this.db = drizzle(this.pool);
  }

  async list(): Promise<Companies> {
    const found = await this.db.select().from(companies).orderBy(companies.name);
    const people = await this.managers();
    return {
      companies: found.map(({ createdAt, id, name, slug, active }) => ({
        id,
        name,
        slug,
        active,
        createdOn: dayOf(createdAt),
        managers: people.filter((person) => person.companyId === id).map(shown),
      })),
    };
  }

  /** For the managers of one company. Every query keeps to it. */
  async ofCompany(companyId: string): Promise<Managers> {
    const found = await this.managers(eq(managers.companyId, companyId));
    return { managers: found.map(shown) };
  }

  private managers(where?: SQL) {
    return this.db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: managers.role,
        companyId: managers.companyId,
        entered: exists(
          this.db.select({ id: account.userId }).from(account).where(eq(account.userId, user.id)),
        ).mapWith(Boolean),
      })
      .from(managers)
      .innerJoin(user, eq(user.id, managers.userId))
      .where(where)
      .orderBy(user.name);
  }

  async save(input: CompanyInput, id?: string): Promise<string> {
    const [saved] = await (
      id
        ? this.db.update(companies).set(input).where(eq(companies.id, id)).returning()
        : this.db.insert(companies).values(input).returning()
    ).catch(explain('ADDRESS_TAKEN'));
    if (!saved) throw new NotFoundException();
    return saved.id;
  }

  /** The person chooses the password with the link of the invitation. */
  async addManager(companyId: string, { name, email, role }: ManagerInput): Promise<void> {
    const id = await this.db
      .transaction(async (tx) => {
        const [saved] = await tx
          .insert(user)
          .values({ name, email, emailVerified: true })
          .returning({ id: user.id });
        if (!saved) throw new Error('The manager was not saved');
        await tx.insert(managers).values({ userId: saved.id, companyId, role });
        return saved.id;
      })
      .catch(explain('EMAIL_TAKEN'));
    await this.invite(id);
  }

  async setRole(userId: string, role: Role, companyId?: string): Promise<void> {
    const changed = await this.db
      .update(managers)
      .set({ role })
      .where(one(userId, companyId))
      .returning({ id: managers.userId });
    if (changed.length === 0) throw new NotFoundException();
  }

  /** Also again, for someone who lost the first one. */
  async invite(userId: string, companyId?: string): Promise<void> {
    const [found] = await this.db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        company: { name: companies.name, slug: companies.slug },
      })
      .from(managers)
      .innerJoin(user, eq(user.id, managers.userId))
      .innerJoin(companies, eq(companies.id, managers.companyId))
      .where(one(userId, companyId));
    if (!found) throw new NotFoundException();
    await this.access.invite(found, found.company).catch((error: unknown) => {
      if (error instanceof ConflictException) throw error;
      this.logger.error('The invitation was not sent', describeError(error));
      throw new ConflictException({ code: 'MAIL_NOT_SENT' } satisfies Conflict);
    });
  }

  /** Goes out at once. What that person signed or approved keeps the name. */
  async removeManager(userId: string, companyId?: string): Promise<void> {
    const removed = await this.db
      .delete(user)
      .where(
        inArray(
          user.id,
          this.db.select({ id: managers.userId }).from(managers).where(one(userId, companyId)),
        ),
      )
      .returning({ id: user.id });
    if (removed.length === 0) throw new NotFoundException();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

/** That manager, and only if it is of that company when there is one. */
const one = (userId: string, companyId?: string) =>
  and(eq(managers.userId, userId), companyId ? eq(managers.companyId, companyId) : undefined);

const shown = ({ id, name, email, role, entered }: ManagerList[number]) => ({
  id,
  name,
  email,
  role,
  entered,
});
