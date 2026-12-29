import { Body, Controller, Get, HttpCode, Inject, Post, UseGuards } from '@nestjs/common';
import {
  type ExamInput,
  examInputSchema,
  type ExamResult,
  type WorkerAccess,
} from '@radarepp/schema';
import { Public } from '../access/access.guard.js';
import { Validate } from '../validate.js';
import { CurrentWorker, WorkerGuard } from './worker.guard.js';
import { type WorkerHolder, WorkerService } from './worker.service.js';

/** Public because a worker has no account: the personal link takes its place. */
@Public()
@UseGuards(WorkerGuard)
@Controller('worker-access')
export class WorkerAccessController {
  constructor(@Inject(WorkerService) private readonly workers: WorkerService) {}

  @Get()
  describe(@CurrentWorker() holder: WorkerHolder): Promise<WorkerAccess> {
    return this.workers.describe(holder);
  }

  @Post('exams')
  @HttpCode(200)
  takeExam(
    @CurrentWorker() holder: WorkerHolder,
    @Body(new Validate(examInputSchema)) input: ExamInput,
  ): Promise<ExamResult> {
    return this.workers.takeExam(holder, input);
  }
}
