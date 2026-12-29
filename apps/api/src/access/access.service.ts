import {
  ForbiddenException,
  Inject,
  Injectable,
  type OnApplicationShutdown,
  UnauthorizedException,
} from '@nestjs/common';
import { type AccessDenied, type Me, type Providers } from '@casco/schema';
import { fromNodeHeaders } from 'better-auth/node';
import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { IncomingHttpHeaders } from 'node:http';
import pg from 'pg';
import { Database, type Transaction } from '../db/database.js';
import { ENV, type Env } from '../env.js';
import { MailService } from '../mail.service.js';
import { type Auth, createAuth } from './auth.js';
import { companies, managers, user } from './schema.js';

export interface Manager {
  name: string;
  email: string;
  companyId: string;
  secondStep: boolean;
}

/** Who is asking, and for which company. Uses the `casco_auth` role, which sees no company data. */
@Injectable()
export class AccessService implements OnApplicationShutdown {
  readonly auth: Auth;
  readonly providers: Providers;
  private readonly pool: pg.Pool;
  private readonly db: NodePgDatabase;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(Database) private readonly database: Database,
    @Inject(MailService) mail: MailService,
  ) {
    this.pool = new pg.Pool({ connectionString: env.AUTH_DATABASE_URL });
    this.db = drizzle(this.pool);
    this.auth = createAuth(env, this.db, mail);
    this.providers = {
      google: env.GOOGLE_CLIENT_ID !== '',
      microsoft: env.MICROSOFT_CLIENT_ID !== '',
    };
  }

  async identify(headers: IncomingHttpHeaders): Promise<Manager> {
    const found = await this.auth.api.getSession({ headers: fromNodeHeaders(headers) });
    if (!found) throw new UnauthorizedException(denied('SIGN_IN_REQUIRED'));
    // Each manager may turn on the second step. From then on, a session that skipped it is worthless.
    if (found.user.twoFactorEnabled && !found.session.secondStep) {
      throw new UnauthorizedException(denied('SIGN_IN_REQUIRED'));
    }

    const [manager] = await this.db
      .select({ companyId: managers.companyId })
      .from(managers)
      .where(eq(managers.userId, found.user.id));
    if (!manager) throw new ForbiddenException(denied('COMPANY_REQUIRED'));
    return {
      name: found.user.name,
      email: found.user.email,
      companyId: manager.companyId,
      secondStep: Boolean(found.user.twoFactorEnabled),
    };
  }

  async describe({ name, email, companyId, secondStep }: Manager): Promise<Me> {
    const company = await this.database.withCompany(companyId, (tx) => this.company(tx));
    if (!company) throw new ForbiddenException(denied('COMPANY_REQUIRED'));
    return { name, email, company, secondStep };
  }

  /** The company of the current transaction. */
  async company(tx: Transaction): Promise<Me['company'] | undefined> {
    const [company] = await tx.select({ name: companies.name }).from(companies);
    return company;
  }

  /** Where the notices of a company go. */
  async managerEmails(companyId: string): Promise<string[]> {
    const found = await this.db
      .select({ email: user.email })
      .from(managers)
      .innerJoin(user, eq(user.id, managers.userId))
      .where(eq(managers.companyId, companyId));
    return found.map(({ email }) => email);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

const denied = (code: AccessDenied['code']): AccessDenied => ({ code });
