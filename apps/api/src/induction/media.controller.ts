import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  MAX_AUDIO_MEGABYTES,
  MAX_VIDEO_MEGABYTES,
  type Media,
  type MediaKind,
  mediaKindSchema,
  type SpeechInput,
  speechInputSchema,
} from '@radarepp/schema';
import type { Request, Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { CurrentManager, Public } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { MediaService } from './media.service.js';

const largest = { video: MAX_VIDEO_MEGABYTES, audio: MAX_AUDIO_MEGABYTES };

type Opened = Awaited<ReturnType<MediaService['open']>>;

/** An iPhone plays a video only if it can ask for it in parts. */
async function play({ body, type, size, range }: Opened, response: Response): Promise<void> {
  response.status(range ? 206 : 200).set({
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    ...(size !== undefined && { 'Content-Length': String(size) }),
    ...(range && { 'Content-Range': range }),
  });
  // Whoever closes the lesson stops it halfway, and that is not an error.
  await pipeline(body, response).catch(() => undefined);
}

@Controller()
export class MediaController {
  constructor(@Inject(MediaService) private readonly media: MediaService) {}

  /** The body is the file itself. */
  @Post('course-media/:kind')
  async upload(
    @CurrentManager() { companyId }: Manager,
    @Param('kind', new Validate(mediaKindSchema)) kind: MediaKind,
    @Req() request: Request,
  ): Promise<Media> {
    const size = Number(request.headers['content-length']);
    if (!(size > 0)) throw new HttpException('Length required', 411);
    if (size > largest[kind] * 1024 * 1024) throw new PayloadTooLargeException();
    const source = request.iterator({ destroyOnReturn: false }) as AsyncGenerator<Buffer>;
    try {
      return await this.media.upload(companyId, kind, source, size);
    } catch (error) {
      // What is left still has to arrive, or the phone never reads why it failed.
      await source.return(undefined);
      request.resume();
      throw error;
    }
  }

  @Post('course-speech')
  speak(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(speechInputSchema)) { text }: SpeechInput,
  ): Promise<Media> {
    return this.media.speak(companyId, text);
  }

  @Get('course-media/:id')
  async open(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    await play(await this.media.open(companyId, id, range), response);
  }

  @Delete('course-media/:id')
  @HttpCode(204)
  remove(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.media.remove(companyId, id);
  }

  /** A player cannot send the token of a worker. The ticket is signed, for one file and some hours. */
  @Public()
  @Get('lesson-media/:ticket')
  async openTicket(
    @Param('ticket') ticket: string,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    await play(await this.media.openTicket(ticket, range), response);
  }
}
