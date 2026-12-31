import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { ENV, type Env } from '../env.js';
import { openPool } from './pool.js';

export type Transaction = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

/** Company data, through the `radarepp_app` role. Row level security applies to every query. */
@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly pool: pg.Pool;
  private readonly db: NodePgDatabase;

  constructor(@Inject(ENV) env: Env) {
    this.pool = openPool(env.APP_DATABASE_URL);
    this.db = drizzle(this.pool);
  }

  /** The only way to reach company data: outside of it, every table looks empty. */
  withCompany<T>(
    companyId: string,
    work: (tx: Transaction) => Promise<T>,
    /** Everything as it was at the first question, also if someone writes meanwhile. */
    still?: 'still',
  ): Promise<T> {
    return this.db.transaction(
      async (tx) => {
        // Local to this transaction, so the pooled connection never keeps it.
        await tx.execute(sql`select set_config('app.company_id', ${companyId}, true)`);
        return work(tx);
      },
      still && { isolationLevel: 'repeatable read', accessMode: 'read only' },
    );
  }

  async ping(): Promise<void> {
    await this.pool.query('select 1');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
