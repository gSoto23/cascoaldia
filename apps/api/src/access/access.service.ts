import {
  ForbiddenException,
  Inject,
  Injectable,
  type OnApplicationShutdown,
  UnauthorizedException,
} from '@nestjs/common';
import { type AccessDenied, type Me, type Providers } from '@radarepp/schema';
import { fromNodeHeaders } from 'better-auth/node';
import { and, eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { randomBytes } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type pg from 'pg';
import { Database, type Transaction } from '../db/database.js';
import { ENV, type Env } from '../env.js';
import { openPool } from '../db/pool.js';
import { MailService } from '../mail.service.js';
import { type Auth, createAuth, passwordAddress } from './auth.js';
import { administrators, companies, managers, user } from './schema.js';

/** Someone may not open the invitation the same day. */
const INVITATION_DAYS = 7;

export interface Manager {
  name: string;
  email: string;
  companyId: string;
  secondStep: boolean;
}

/** Who is asking, and for which company. Uses the `radarepp_auth` role, which sees no company data. */
@Injectable()
export class AccessService implements OnApplicationShutdown {
  readonly auth: Auth;
  readonly providers: Providers;
  private readonly pool: pg.Pool;
  private readonly db: NodePgDatabase;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(Database) private readonly database: Database,
    @Inject(MailService) private readonly mail: MailService,
  ) {
    this.pool = openPool(env.AUTH_DATABASE_URL);
    this.db = drizzle(this.pool);
    this.auth = createAuth(env, this.db, mail);
    this.providers = {
      google: env.GOOGLE_CLIENT_ID !== '',
      microsoft: env.MICROSOFT_CLIENT_ID !== '',
    };
  }

  async identify(headers: IncomingHttpHeaders): Promise<Manager> {
    const found = await this.session(headers);
    const [manager] = await this.db
      .select({ companyId: managers.companyId })
      .from(managers)
      .innerJoin(companies, and(eq(companies.id, managers.companyId), eq(companies.active, true)))
      .where(eq(managers.userId, found.user.id));
    if (!manager) {
      if (!(await this.isAdministrator(found.user.id))) {
        throw new ForbiddenException(denied('COMPANY_REQUIRED'));
      }
      throw new ForbiddenException(
        denied(found.user.twoFactorEnabled ? 'ADMINISTRATOR' : 'SECOND_STEP_REQUIRED'),
      );
    }
    return {
      name: found.user.name,
      email: found.user.email,
      companyId: manager.companyId,
      secondStep: Boolean(found.user.twoFactorEnabled),
    };
  }

  /** For them the second step is not optional. */
  async requireAdministrator(headers: IncomingHttpHeaders): Promise<void> {
    const { user } = await this.session(headers);
    if (!(await this.isAdministrator(user.id))) throw new ForbiddenException();
    if (!user.twoFactorEnabled) throw new ForbiddenException(denied('SECOND_STEP_REQUIRED'));
  }

  private async isAdministrator(userId: string): Promise<boolean> {
    return (await this.db.$count(administrators, eq(administrators.userId, userId))) > 0;
  }

  private async session(headers: IncomingHttpHeaders) {
    const found = await this.auth.api.getSession({ headers: fromNodeHeaders(headers) });
    if (!found) throw new UnauthorizedException(denied('SIGN_IN_REQUIRED'));
    // Each manager may turn on the second step. From then on, a session that skipped it is worthless.
    if (found.user.twoFactorEnabled && !found.session.secondStep) {
      throw new UnauthorizedException(denied('SIGN_IN_REQUIRED'));
    }
    return found;
  }

  /** Mails a new manager the way to choose a password. It uses the same link as a forgotten one. */
  async invite(person: { id: string; name: string; email: string }, company: string) {
    const token = randomBytes(24).toString('base64url');
    const { internalAdapter } = await this.auth.$context;
    await internalAdapter.createVerificationValue({
      identifier: `reset-password:${token}`,
      value: person.id,
      expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000),
    });
    await this.mail.send({
      to: person.email,
      subject: `${company} ya está en RadarEPP`,
      text: `Hola, ${person.name}:

Ya podés administrar ${company} en RadarEPP. Abrí este enlace para elegir tu contraseña. Sirve por ${INVITATION_DAYS} días y una sola vez:

${passwordAddress(this.env.APP_URL, token)}

Después entrás con este correo en ${this.env.APP_URL}

Si se te vence, abrí esa misma página y tocá «¿Olvidaste tu contraseña?».

RadarEPP
`,
    });
  }

  async describe({ name, email, companyId, secondStep }: Manager): Promise<Me> {
    const company = await this.database.withCompany(companyId, (tx) => this.company(tx));
    if (!company) throw new ForbiddenException(denied('COMPANY_REQUIRED'));
    return { name, email, company, secondStep };
  }

  /** The company of the current transaction. */
  async company(tx: Transaction): Promise<Me['company'] | undefined> {
    const [company] = await tx.select({ id: companies.id, name: companies.name }).from(companies);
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
