import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  daySchema,
  type Entries,
  type Pairing,
  type PhoneInput,
  phoneInputSchema,
  type Phones,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { GateService } from './gate.service.js';
import { PhonesService } from './phones.service.js';

@Controller('gate-phones')
export class GatePhonesController {
  constructor(@Inject(PhonesService) private readonly phones: PhonesService) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<Phones> {
    return this.phones.list(companyId);
  }

  @Post()
  add(
    @CurrentManager() manager: Manager,
    @Body(new Validate(phoneInputSchema)) { name }: PhoneInput,
  ): Promise<Pairing> {
    return this.phones.add(manager, name);
  }

  @Delete(':id')
  @HttpCode(204)
  disconnect(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.phones.disconnect(companyId, id);
  }
}

@Controller('entries')
export class EntriesController {
  constructor(@Inject(GateService) private readonly gate: GateService) {}

  /** Of one day, or of today. */
  @Get()
  list(
    @CurrentManager() { companyId }: Manager,
    @Query('day', new Validate(daySchema.optional())) day?: string,
  ): Promise<Entries> {
    return this.gate.entries(companyId, day);
  }
}
