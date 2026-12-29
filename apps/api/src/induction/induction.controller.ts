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
} from '@nestjs/common';
import {
  type AttemptDetail,
  type Audience,
  audienceSchema,
  type CorrectionInput,
  correctionInputSchema,
  type CourseInput,
  courseInputSchema,
  type Courses,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { InductionService } from './induction.service.js';
import { WorkerService } from './worker.service.js';

@Controller()
export class InductionController {
  constructor(
    @Inject(InductionService) private readonly induction: InductionService,
    @Inject(WorkerService) private readonly workers: WorkerService,
  ) {}

  @Get('courses')
  courses(@CurrentManager() { companyId }: Manager): Promise<Courses> {
    return this.induction.courses(companyId);
  }

  @Put('courses/:audience')
  @HttpCode(204)
  publish(
    @CurrentManager() manager: Manager,
    @Param('audience', new Validate(audienceSchema)) audience: Audience,
    @Body(new Validate(courseInputSchema)) input: CourseInput,
  ): Promise<void> {
    return this.induction.publish(manager, audience, input);
  }

  @Post('people/:id/induction-link')
  createLink(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ token: string; expiresOn: string }> {
    return this.workers.createLink(companyId, id);
  }

  @Delete('people/:id/induction-link')
  @HttpCode(204)
  removeLink(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.workers.removeLink(companyId, id);
  }

  @Get('induction-attempts/:id')
  attempt(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AttemptDetail> {
    return this.workers.attempt(companyId, id);
  }

  @Post('induction-attempts/:id/correction')
  @HttpCode(204)
  correct(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(correctionInputSchema)) { reason }: CorrectionInput,
  ): Promise<void> {
    return this.induction.correct(manager, id, reason);
  }
}
