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
  Put,
  Query,
} from '@nestjs/common';
import {
  type EntriesQuery,
  entriesQuerySchema,
  type Entries,
  type Pairing,
  type PhoneInput,
  phoneInputSchema,
  type Phones,
  type StationSettings,
  type StationState,
  stationSettingsSchema,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { FacesService } from './faces.service.js';
import { GateService } from './gate.service.js';
import { PhonesService } from './phones.service.js';
import { StationService } from './station.service.js';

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
    @Query(new Validate(entriesQuerySchema)) query: EntriesQuery,
  ): Promise<Entries> {
    return this.gate.entries(companyId, query);
  }
}

@Controller('station-settings')
export class StationSettingsController {
  constructor(
    @Inject(StationService) private readonly stations: StationService,
    @Inject(FacesService) private readonly faces: FacesService,
  ) {}

  @Get()
  async read(@CurrentManager() { companyId }: Manager): Promise<StationState> {
    return { ...(await this.stations.settings(companyId)), faceReady: this.faces.ready };
  }

  @Put()
  @HttpCode(204)
  save(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(stationSettingsSchema)) input: StationSettings,
  ): Promise<void> {
    return this.stations.save(companyId, input);
  }
}
