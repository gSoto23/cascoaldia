import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Put,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { type MarksInput, marksInputSchema, type TrainingQueue } from '@radarepp/schema';
import type { Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { ForAdministrators } from '../access/access.guard.js';
import { Validate } from '../validate.js';
import { MarksService } from './marks.service.js';

const IDLE = 2 * 60_000;

/** The pictures of every plant that turned it on. No plant can enter here. */
@ForAdministrators()
@Controller('administration/training')
export class MarksController {
  constructor(@Inject(MarksService) private readonly marks: MarksService) {}

  @Get()
  queue(): Promise<TrainingQueue> {
    return this.marks.queue();
  }

  @Get('file')
  async take(@Res() response: Response): Promise<void> {
    const { name, body } = await this.marks.take();
    // A download that nobody receives stops.
    response.setTimeout(IDLE, () => response.destroy());
    response.type('application/zip').attachment(name);
    // It already said what failed. Here only the connection is left, and it closes.
    await pipeline(body, response).catch(() => undefined);
  }

  @Get(':companyId/:id')
  async picture(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.marks.picture(companyId, id), { type: 'image/jpeg' });
  }

  @Put(':companyId/:id')
  @HttpCode(204)
  mark(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(marksInputSchema)) { marks }: MarksInput,
  ): Promise<void> {
    return this.marks.mark(companyId, id, marks);
  }

  @Delete(':companyId/:id')
  @HttpCode(204)
  discard(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.marks.discard(companyId, id);
  }
}
