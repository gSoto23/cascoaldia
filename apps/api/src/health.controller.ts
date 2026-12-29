import { Controller, Get, Inject } from '@nestjs/common';
import { Public } from './access/access.guard.js';
import { Database } from './db/database.js';

@Controller('health')
export class HealthController {
  constructor(@Inject(Database) private readonly database: Database) {}

  /** Public because Docker and the uptime monitor have no session. */
  @Public()
  @Get()
  async check(): Promise<{ status: 'ok' }> {
    await this.database.ping();
    return { status: 'ok' };
  }
}
