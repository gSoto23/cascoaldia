import {
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  type Format,
  formatSchema,
  type Range,
  rangeSchema,
  type ReportKind,
  reportKindSchema,
  type ReportPeople,
  searchSchema,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { drawReport } from './draw.js';
import { drawPoster } from './poster.js';
import { ReportsService } from './reports.service.js';

@Controller('reports')
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  @Get('people')
  people(
    @CurrentManager() { companyId }: Manager,
    @Query('search', new Validate(searchSchema)) search: string,
  ): Promise<ReportPeople> {
    return this.reports.findPeople(companyId, search);
  }

  /** For the wall: how the workers get to their badge and their courses. */
  @Get('poster')
  async poster(@CurrentManager() { companyId }: Manager): Promise<StreamableFile> {
    return new StreamableFile(await drawPoster(await this.reports.poster(companyId)), {
      type: 'application/pdf',
      disposition: 'attachment; filename="afiche-radarepp.pdf"',
    });
  }

  @Get('people/:id/:format')
  async person(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('format', new Validate(formatSchema)) format: Format,
  ): Promise<StreamableFile> {
    return drawReport(await this.reports.person(manager, id), format);
  }

  @Get('contractors/:id/:format')
  async contractor(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('format', new Validate(formatSchema)) format: Format,
  ): Promise<StreamableFile> {
    return drawReport(await this.reports.contractor(manager, id), format);
  }

  @Get('between/:kind/:format')
  async between(
    @CurrentManager() manager: Manager,
    @Param('kind', new Validate(reportKindSchema)) kind: ReportKind,
    @Param('format', new Validate(formatSchema)) format: Format,
    @Query(new Validate(rangeSchema)) range: Range,
  ): Promise<StreamableFile> {
    return drawReport(await this.reports.between(manager, kind, range), format);
  }
}
