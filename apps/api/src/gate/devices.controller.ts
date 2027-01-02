import { Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe } from '@nestjs/common';
import type { Devices } from '@radarepp/schema';
import { ForAdministrators } from '../access/access.guard.js';
import { DevicesService } from './devices.service.js';
import { PhonesService } from './phones.service.js';

/** The phones and stations of every account. No account can enter here. */
@ForAdministrators()
@Controller('administration/devices')
export class DevicesController {
  constructor(
    @Inject(DevicesService) private readonly devices: DevicesService,
    @Inject(PhonesService) private readonly phones: PhonesService,
  ) {}

  @Get()
  async list(): Promise<Devices> {
    return { devices: await this.devices.list() };
  }

  @Delete(':companyId/:id')
  @HttpCode(204)
  disconnect(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.phones.disconnect(companyId, id);
  }
}
