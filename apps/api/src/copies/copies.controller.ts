import { Controller, Get, Inject, Res } from '@nestjs/common';
import type { AccountCopies } from '@radarepp/schema';
import type { Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { CopiesService } from './copies.service.js';

const IDLE = 2 * 60_000;

/** Everything of one account. Only its managers of safety, and who runs the platform. */
@Controller('account-copies')
export class CopiesController {
  constructor(@Inject(CopiesService) private readonly copies: CopiesService) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<AccountCopies> {
    return this.copies.list(companyId);
  }

  @Get('file')
  async take(@CurrentManager() manager: Manager, @Res() response: Response): Promise<void> {
    const { name, body } = await this.copies.take(manager);
    // A download that nobody receives lets go of the account.
    response.setTimeout(IDLE, () => response.destroy());
    response.type('application/zip').attachment(name);
    // It already said what failed. Here only the connection is left, and it closes.
    await pipeline(body, response).catch(() => undefined);
  }
}
