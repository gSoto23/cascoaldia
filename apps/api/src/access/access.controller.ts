import { Controller, Get, Inject } from '@nestjs/common';
import type { Me, Providers } from '@radarepp/schema';
import { AlsoForWarehouse, CurrentManager, Public } from './access.guard.js';
import { AccessService, type Manager } from './access.service.js';

@Controller()
export class AccessController {
  constructor(@Inject(AccessService) private readonly access: AccessService) {}

  @AlsoForWarehouse()
  @Get('me')
  me(@CurrentManager() manager: Manager): Promise<Me> {
    return this.access.describe(manager);
  }

  /** Public because the sign-in screen needs it to know which buttons to show. */
  @Public()
  @Get('providers')
  providers(): Providers {
    return this.access.providers;
  }
}
