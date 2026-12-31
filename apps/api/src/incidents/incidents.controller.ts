import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  type IncidentDetail,
  type IncidentEnd,
  incidentEndSchema,
  type IncidentInput,
  incidentInputSchema,
  type Incidents,
  type IncidentTold,
  incidentToldSchema,
} from '@radarepp/schema';
import { CurrentManager, Public } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { CurrentWorkerPhone, WorkerPhoneGuard } from '../profile/phone.guard.js';
import type { WorkerPhone } from '../profile/pins.service.js';
import { drawReport } from '../reports/draw.js';
import { Validate } from '../validate.js';
import { IncidentsService } from './incidents.service.js';

@Controller('incidents')
export class IncidentsController {
  constructor(@Inject(IncidentsService) private readonly incidents: IncidentsService) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<Incidents> {
    return this.incidents.list(companyId);
  }

  @Get(':id')
  one(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<IncidentDetail> {
    return this.incidents.one(companyId, id);
  }

  /** The id is chosen by the browser, so sending it twice saves it once. */
  @Put(':id')
  @HttpCode(204)
  save(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(incidentInputSchema)) input: IncidentInput,
  ): Promise<void> {
    return this.incidents.save(manager, id, input);
  }

  @Post(':id/told')
  @HttpCode(204)
  told(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(incidentToldSchema)) input: IncidentTold,
  ): Promise<void> {
    return this.incidents.told(manager, id, input);
  }

  @Post(':id/end')
  @HttpCode(204)
  end(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(incidentEndSchema)) input: IncidentEnd,
  ): Promise<void> {
    return this.incidents.end(manager, id, input);
  }

  @Get(':id/notice')
  async notice(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return drawReport(await this.incidents.notice(manager, id), 'pdf');
  }

  @Get(':id/people')
  async people(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return drawReport(await this.incidents.listed(manager, id), 'xlsx');
  }
}

/**
 * Public because a worker has no account: the token of the phone takes its place. It does not ask
 * for the terms: nobody has to accept them to know what happened to their own data.
 */
@Public()
@UseGuards(WorkerPhoneGuard)
@Controller('profile/incidents')
export class OwnIncidentsController {
  constructor(@Inject(IncidentsService) private readonly incidents: IncidentsService) {}

  @Get()
  list(@CurrentWorkerPhone() phone: WorkerPhone) {
    return this.incidents.own(phone);
  }
}
