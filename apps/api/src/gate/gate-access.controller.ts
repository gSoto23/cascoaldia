import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  type Connection,
  type DeviceReport,
  deviceReportSchema,
  type EntriesInput,
  entriesInputSchema,
  type FaceAnswer,
  type GateList,
  LINK_HEADER,
  type PendingReview,
  reviewInputSchema,
  type TrainingPicture,
  trainingPictureSchema,
} from '@radarepp/schema';
import type { Request } from 'express';
import { Public } from '../access/access.guard.js';
import { Validate } from '../validate.js';
import { readFile } from '../files/body.js';
import { FacesService } from './faces.service.js';
import { CurrentPhone, GateGuard } from './gate.guard.js';
import { GateService } from './gate.service.js';
import { ReviewsService } from './reviews.service.js';
import { TrainingService } from './training.service.js';
import { type Phone, PhonesService } from './phones.service.js';

/** Public because a guard has no account: the code of the QR takes its place, once. */
@Public()
@Controller('gate-connect')
export class GateConnectController {
  constructor(@Inject(PhonesService) private readonly phones: PhonesService) {}

  @Post()
  @HttpCode(200)
  connect(@Headers(LINK_HEADER) code = ''): Promise<Connection> {
    return this.phones.connect(code);
  }
}

/** Public because a guard has no account: the token of the phone takes its place. */
@Public()
@UseGuards(GateGuard)
@Controller('gate-access')
export class GateAccessController {
  constructor(
    @Inject(GateService) private readonly gate: GateService,
    @Inject(FacesService) private readonly faces: FacesService,
    @Inject(TrainingService) private readonly training: TrainingService,
    @Inject(ReviewsService) private readonly reviews: ReviewsService,
    @Inject(PhonesService) private readonly phones: PhonesService,
  ) {}

  @Post('status')
  @HttpCode(204)
  status(
    @CurrentPhone() phone: Phone,
    @Body(new Validate(deviceReportSchema)) report: DeviceReport,
  ): Promise<void> {
    return this.phones.report(phone, report);
  }

  @Get('list')
  list(@CurrentPhone() { companyId }: Phone): Promise<GateList> {
    return this.gate.list(companyId);
  }

  @Get('photos/:id')
  async photo(
    @CurrentPhone() { companyId }: Phone,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.gate.photo(companyId, id), { type: 'image/webp' });
  }

  /** The body is the JPEG of the camera itself. Nobody keeps it here. */
  @Post('people/:id/face')
  @HttpCode(200)
  async face(
    @CurrentPhone() phone: Phone,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
  ): Promise<FaceAnswer> {
    return this.faces.confirm(phone, id, await readFile(request, 4));
  }

  /** The body is the person in the picture of the camera. Only of who accepted it. */
  @Post('people/:id/training')
  @HttpCode(204)
  async keep(
    @CurrentPhone() phone: Phone,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new Validate(trainingPictureSchema)) picture: TrainingPicture,
    @Req() request: Request,
  ): Promise<void> {
    await this.training.keep(phone, id, picture, await readFile(request, 4));
  }

  /** If a station stopped this person and nobody has checked it. */
  @Get('people/:id/review')
  review(
    @CurrentPhone() { companyId }: Phone,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PendingReview> {
    return this.reviews.of(companyId, id);
  }

  @Post('reviews/:id')
  @HttpCode(204)
  finish(
    @CurrentPhone() phone: Phone,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(reviewInputSchema)) { wore }: { wore: boolean },
  ): Promise<void> {
    return this.reviews.finishFrom(phone, id, wore);
  }

  @Post('entries')
  @HttpCode(204)
  record(
    @CurrentPhone() phone: Phone,
    @Body(new Validate(entriesInputSchema)) { entries }: EntriesInput,
  ): Promise<void> {
    return this.gate.record(phone, entries);
  }
}
