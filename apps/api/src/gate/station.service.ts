import { Inject, Injectable } from '@nestjs/common';
import type { StationSettings } from '@radarepp/schema';
import { Database, type Transaction } from '../db/database.js';
import { stationSettings } from './schema.js';

/** The face and the pictures stay off until the manager turns them on. */
const DEFAULTS: StationSettings = {
  face: false,
  checks: { helmet: 'warn', vest: 'warn' },
  training: false,
};

/** What the stations check in each company. */
@Injectable()
export class StationService {
  constructor(@Inject(Database) private readonly database: Database) {}

  settings(companyId: string): Promise<StationSettings> {
    return this.database.withCompany(companyId, (tx) => this.read(tx));
  }

  async read(tx: Transaction): Promise<StationSettings> {
    const [saved] = await tx
      .select({
        face: stationSettings.face,
        checks: stationSettings.checks,
        training: stationSettings.training,
      })
      .from(stationSettings);
    return saved ?? DEFAULTS;
  }

  async save(companyId: string, settings: StationSettings): Promise<void> {
    await this.database.withCompany(companyId, (tx) =>
      tx
        .insert(stationSettings)
        .values(settings)
        .onConflictDoUpdate({ target: stationSettings.companyId, set: settings }),
    );
  }
}
