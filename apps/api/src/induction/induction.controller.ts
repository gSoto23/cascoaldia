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
  type Assignment,
  assignmentSchema,
  type AttemptDetail,
  type CorrectionInput,
  correctionInputSchema,
  type CourseInput,
  courseInputSchema,
  type CourseKey,
  courseKeySchema,
  type Courses,
  type ExtraCourseInput,
  type Library,
  type PositionCourses,
  positionCoursesSchema,
  extraCourseInputSchema,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { CoursesService } from './courses.service.js';
import { library } from './library.js';
import { InductionService } from './induction.service.js';
import { SpeechService } from './speech.service.js';
import { WorkerService } from './worker.service.js';

@Controller()
export class InductionController {
  constructor(
    @Inject(InductionService) private readonly induction: InductionService,
    @Inject(CoursesService) private readonly extra: CoursesService,
    @Inject(WorkerService) private readonly workers: WorkerService,
    @Inject(SpeechService) private readonly speech: SpeechService,
  ) {}

  @Get('courses')
  async courses(@CurrentManager() { companyId }: Manager): Promise<Courses> {
    return {
      courses: await this.induction.inductions(companyId),
      extra: await this.extra.list(companyId),
      speech: this.speech.ready,
    };
  }

  /** The finished courses of RadarEPP. */
  @Get('library')
  library(): Library {
    return { courses: library };
  }

  @Put('library/:key')
  @HttpCode(204)
  assign(
    @CurrentManager() manager: Manager,
    @Param('key') key: string,
    @Body(new Validate(assignmentSchema)) input: Assignment,
  ): Promise<void> {
    return this.extra.assign(manager, key, input);
  }

  @Post('courses')
  async addCourse(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(extraCourseInputSchema)) input: ExtraCourseInput,
  ) {
    return { id: await this.extra.save(companyId, input) };
  }

  @Put('courses/:id/details')
  @HttpCode(204)
  async changeCourse(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(extraCourseInputSchema)) input: ExtraCourseInput,
  ): Promise<void> {
    await this.extra.save(companyId, input, id);
  }

  @Delete('courses/:id')
  @HttpCode(204)
  removeCourse(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.extra.remove(companyId, id);
  }

  @Put('positions/:id/courses')
  @HttpCode(204)
  setForPosition(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(positionCoursesSchema)) { courseIds }: PositionCourses,
  ): Promise<void> {
    return this.extra.setForPosition(companyId, id, courseIds);
  }

  @Put('people/:personId/courses/:courseId')
  @HttpCode(204)
  giveCourse(
    @CurrentManager() { companyId }: Manager,
    @Param('personId', ParseUUIDPipe) personId: string,
    @Param('courseId', ParseUUIDPipe) courseId: string,
  ): Promise<void> {
    return this.workers.changeCourse(companyId, { personId, courseId }, 'give');
  }

  @Delete('people/:personId/courses/:courseId')
  @HttpCode(204)
  takeCourse(
    @CurrentManager() { companyId }: Manager,
    @Param('personId', ParseUUIDPipe) personId: string,
    @Param('courseId', ParseUUIDPipe) courseId: string,
  ): Promise<void> {
    return this.workers.changeCourse(companyId, { personId, courseId }, 'take');
  }

  /** Publishes a version of an induction or of another course. */
  @Put('courses/:key')
  @HttpCode(204)
  publish(
    @CurrentManager() manager: Manager,
    @Param('key', new Validate(courseKeySchema)) key: CourseKey,
    @Body(new Validate(courseInputSchema)) input: CourseInput,
  ): Promise<void> {
    return this.induction.publish(manager, key, input);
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
