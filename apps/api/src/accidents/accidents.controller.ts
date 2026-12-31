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
  type StreamableFile,
} from '@nestjs/common';
import {
  type AccidentDetail,
  type AccidentFollow,
  accidentFollowSchema,
  type AccidentInput,
  accidentInputSchema,
  type AccidentReport,
  accidentReportSchema,
  type Accidents,
  type AccidentSettings,
  accidentSettingsSchema,
  type AccidentStudy,
  accidentStudySchema,
  accidentVoidSchema,
  type InsurerInput,
  insurerInputSchema,
  yearSchema,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { drawReport } from '../reports/draw.js';
import { Validate } from '../validate.js';
import { AccidentReportsService } from './accident-reports.service.js';
import { AccidentsService } from './accidents.service.js';

@Controller('accidents')
export class AccidentsController {
  constructor(
    @Inject(AccidentsService) private readonly accidents: AccidentsService,
    @Inject(AccidentReportsService) private readonly reports: AccidentReportsService,
  ) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<Accidents> {
    return this.accidents.list(companyId);
  }

  @Get('settings')
  settings(@CurrentManager() { companyId }: Manager): Promise<AccidentSettings> {
    return this.accidents.ownSettings(companyId);
  }

  @Put('settings')
  @HttpCode(204)
  saveSettings(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(accidentSettingsSchema)) input: AccidentSettings,
  ): Promise<void> {
    return this.accidents.saveSettings(companyId, input);
  }

  @Get('year/:year')
  async year(
    @CurrentManager() manager: Manager,
    @Param('year', new Validate(yearSchema)) year: string,
  ): Promise<StreamableFile> {
    return drawReport(await this.reports.year(manager, year), 'xlsx');
  }

  @Get(':id')
  one(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccidentDetail> {
    return this.accidents.one(companyId, id);
  }

  @Put(':id')
  @HttpCode(204)
  save(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(accidentInputSchema)) input: AccidentInput,
  ): Promise<void> {
    return this.accidents.save(manager, id, input);
  }

  @Put(':id/follow')
  @HttpCode(204)
  follow(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(accidentFollowSchema)) input: AccidentFollow,
  ): Promise<void> {
    return this.accidents.follow(manager, id, input);
  }

  @Put(':id/study')
  @HttpCode(204)
  study(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(accidentStudySchema)) input: AccidentStudy,
  ): Promise<void> {
    return this.accidents.study(manager, id, input);
  }

  @Post(':id/void')
  @HttpCode(204)
  void(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(accidentVoidSchema)) { reason }: { reason: string },
  ): Promise<void> {
    return this.accidents.void(manager, id, reason);
  }

  /** It changes nothing. It is not a GET because an address stays written in logs. */
  @Post(':id/insurer')
  @HttpCode(200)
  async insurer(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(insurerInputSchema)) input: InsurerInput,
  ): Promise<StreamableFile> {
    return drawReport(await this.reports.forInsurer(manager, id, input), 'pdf');
  }

  @Get(':id/report/:kind')
  async report(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind', new Validate(accidentReportSchema)) kind: AccidentReport,
  ): Promise<StreamableFile> {
    return drawReport(await this.reports.one(manager, id, kind), 'pdf');
  }
}
