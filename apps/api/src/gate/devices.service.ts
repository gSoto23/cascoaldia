import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { TIME_ZONE } from '@radarepp/rules';
import type { Device } from '@radarepp/schema';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { AccessService } from '../access/access.service.js';
import { AdministrationService } from '../administration/administration.service.js';
import { Database } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { openPool } from '../db/pool.js';
import { ENV, type Env } from '../env.js';
import { type Mail, MailService } from '../mail.service.js';
import { gatePhones } from './schema.js';

const MINUTE = 60_000;
/** They say how they are every minute. A short cut of the internet is not a problem. */
const STOPPED_AFTER = 15 * MINUTE;
const REVIEW_EVERY = 5 * MINUTE;

interface Row extends Record<string, unknown> {
  id: string;
  company_id: string;
  name: string;
  last_seen_at: string;
  kind: Device['kind'];
  version: string | null;
  camera: boolean | null;
  model: string | null;
  waiting: number;
  in_use: boolean;
}

function statusOf({ kind, camera, model, in_use: inUse }: Row, lastSeen: Date): Device['status'] {
  const station = kind === 'station';
  if (Date.now() - lastSeen.getTime() > STOPPED_AFTER) {
    return station && inUse ? 'stopped' : 'quiet';
  }
  return station && (camera === false || model === null) ? 'failing' : 'working';
}

/** For who runs the platform: how every phone and station is doing, and a notice when one stops. */
@Injectable()
export class DevicesService implements OnApplicationShutdown {
  private readonly logger = new Logger(DevicesService.name);
  private readonly pool: pg.Pool;
  private readonly db: NodePgDatabase;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(Database) private readonly database: Database,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(AdministrationService) private readonly administration: AdministrationService,
    @Inject(MailService) private readonly mail: MailService,
  ) {
    this.pool = openPool(env.ADMIN_DATABASE_URL, 1);
    this.db = drizzle(this.pool);
  }

  /** Of the active accounts. The database answers: this role cannot read what a company keeps. */
  async list(): Promise<Device[]> {
    const { rows } = await this.db.execute<Row>(sql`select * from gate_devices(${TIME_ZONE})`);
    const { companies } = await this.administration.list();
    const names = new Map(
      companies.filter(({ active }) => active).map(({ id, name }) => [id, name]),
    );
    return rows.flatMap((row) => {
      const company = names.get(row.company_id);
      if (company === undefined) return [];
      const lastSeen = new Date(row.last_seen_at);
      return {
        id: row.id,
        companyId: row.company_id,
        company,
        name: row.name,
        kind: row.kind,
        version: row.version,
        camera: row.camera,
        model: row.model,
        waiting: row.waiting,
        lastSeenAt: lastSeen.toISOString(),
        status: statusOf(row, lastSeen),
      };
    });
  }

  /** Once each time one stops. */
  async review(): Promise<void> {
    const stopped = (await this.list()).filter(({ status }) => status === 'stopped');
    const mine: Device[] = [];
    for (const device of stopped) {
      // Marked first: a notice that fails is in the records, and never goes out twice.
      const marked = await this.database.withCompany(device.companyId, (tx) =>
        tx
          .update(gatePhones)
          .set({ stoppedNoticeAt: new Date() })
          .where(
            and(
              eq(gatePhones.id, device.id),
              // It may have come back since it was read.
              lt(gatePhones.lastSeenAt, new Date(Date.now() - STOPPED_AFTER)),
              or(
                isNull(gatePhones.stoppedNoticeAt),
                lt(gatePhones.stoppedNoticeAt, gatePhones.lastSeenAt),
              ),
            ),
          )
          .returning({ id: gatePhones.id }),
      );
      if (marked.length > 0) mine.push(device);
    }
    if (mine.length === 0) return;
    for (const { email } of await this.access.administrators()) {
      await this.mail
        .send(stoppedMail(email, mine, `${this.env.APP_URL}/estaciones`))
        .catch((error: unknown) => {
          this.logger.error('The notice of a station was not sent', describeError(error));
        });
    }
  }

  start(): void {
    this.timer = setInterval(() => {
      this.review().catch((error: unknown) => {
        this.logger.error('The stations were not reviewed', describeError(error));
      });
    }, REVIEW_EVERY);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.pool.end();
  }
}

const moment = (value: string) =>
  new Intl.DateTimeFormat('es-CR', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(new Date(value));

const stoppedMail = (to: string, devices: Device[], url: string): Mail => ({
  to,
  subject:
    devices.length === 1
      ? 'Una estación dejó de responder'
      : `${devices.length} estaciones dejaron de responder`,
  text: `Sin señal, en horas en que se usan:

${devices.map(({ company, name, lastSeenAt }) => `- ${company}, ${name}. Última señal: ${moment(lastSeenAt)}`).join('\n')}

Puede ser la corriente, el internet o la computadora. Mirá cómo está cada una en ${url}

Este aviso llega una vez, hasta que la estación vuelva y se detenga de nuevo.

RadarEPP
`,
});
