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
  reviewInputSchema,
  type Reviews,
  type Phones,
  type StationSettings,
  type StationState,
  stationSettingsSchema,
  trainingAllowedSchema,
  type TrainingPermission,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { FacesService } from './faces.service.js';
import { GateService } from './gate.service.js';
import { PhonesService } from './phones.service.js';
import { ReviewsService } from './reviews.service.js';
import { StationService } from './station.service.js';
import { TrainingService } from './training.service.js';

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
    @Inject(TrainingService) private readonly training: TrainingService,
  ) {}

  @Get()
  async read(@CurrentManager() { companyId }: Manager): Promise<StationState> {
    return {
      ...(await this.stations.settings(companyId)),
      faceReady: this.faces.ready,
      pictures: await this.training.total(companyId),
    };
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

/** What a person allows, changed by the manager they ask. */
@Controller('training-permissions')
export class TrainingPermissionsController {
  constructor(@Inject(TrainingService) private readonly training: TrainingService) {}

  @Get(':id')
  read(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TrainingPermission> {
    return this.training.permission(companyId, id);
  }

  @Put(':id')
  @HttpCode(204)
  change(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(trainingAllowedSchema)) { allowed }: { allowed: boolean },
  ): Promise<void> {
    return this.training.setAllowed(companyId, id, allowed);
  }
}

@Controller('station-reviews')
export class StationReviewsController {
  constructor(@Inject(ReviewsService) private readonly reviews: ReviewsService) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<Reviews> {
    return this.reviews.list(companyId);
  }

  @Post(':id')
  @HttpCode(204)
  finish(
    @CurrentManager() { companyId, name }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(reviewInputSchema)) { wore }: { wore: boolean },
  ): Promise<void> {
    return this.reviews.finish(companyId, name, id, wore);
  }
}
