import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  type DataRequests,
  type OwnRequestInput,
  ownRequestInputSchema,
  type RequestAnswer,
  requestAnswerSchema,
  type RequestDetail,
  type RequestInput,
  requestInputSchema,
  requestTextSchema,
} from '@radarepp/schema';
import { CurrentManager, Public } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { CurrentWorkerPhone, WorkerPhoneGuard } from '../profile/phone.guard.js';
import type { WorkerPhone } from '../profile/pins.service.js';
import { drawPdf } from '../reports/pdf.js';
import { fileName, type Report } from '../reports/report.js';
import { Validate } from '../validate.js';
import { CopyService } from './copy.service.js';
import { RequestsService } from './requests.service.js';

const draw = async (report: Report) =>
  new StreamableFile(await drawPdf(report), {
    type: 'application/pdf',
    disposition: `attachment; filename="${fileName(report)}.pdf"`,
  });

@Controller('requests')
export class RequestsController {
  constructor(
    @Inject(RequestsService) private readonly requests: RequestsService,
    @Inject(CopyService) private readonly copies: CopyService,
  ) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<DataRequests> {
    return this.requests.list(companyId);
  }

  @Get(':id')
  one(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequestDetail> {
    return this.requests.one(companyId, id);
  }

  @Post()
  @HttpCode(204)
  register(
    @CurrentManager() manager: Manager,
    @Body(new Validate(requestInputSchema)) input: RequestInput,
  ): Promise<void> {
    return this.requests.register(manager, input);
  }

  @Post(':id/question')
  @HttpCode(204)
  askForMore(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(requestTextSchema)) { text }: { text: string },
  ): Promise<void> {
    return this.requests.askForMore(companyId, id, text);
  }

  @Post(':id/reply')
  @HttpCode(204)
  complete(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(requestTextSchema)) { text }: { text: string },
  ): Promise<void> {
    return this.requests.complete(companyId, id, text);
  }

  @Post(':id/answer')
  @HttpCode(204)
  answer(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(requestAnswerSchema)) input: RequestAnswer,
  ): Promise<void> {
    return this.requests.answer(manager, id, input);
  }

  /** What was asked and answered, to hand it over on paper. */
  @Get(':id/receipt')
  async receipt(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return draw(await this.copies.receipt(manager, id));
  }

  @Get(':id/copy')
  async copy(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return draw(await this.copies.forManager(manager, id));
  }
}

/**
 * Public because a worker has no account: the token of the phone takes its place. It does not ask
 * for the terms: nobody has to accept them to ask about their own data.
 */
@Public()
@UseGuards(WorkerPhoneGuard)
@Controller('profile/requests')
export class OwnRequestsController {
  constructor(
    @Inject(RequestsService) private readonly requests: RequestsService,
    @Inject(CopyService) private readonly copies: CopyService,
  ) {}

  @Get()
  list(@CurrentWorkerPhone() phone: WorkerPhone) {
    return this.requests.own(phone);
  }

  @Post()
  @HttpCode(204)
  ask(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Body(new Validate(ownRequestInputSchema)) input: OwnRequestInput,
  ): Promise<void> {
    return this.requests.ask(phone, input);
  }

  @Post(':id/reply')
  @HttpCode(204)
  complete(
    @CurrentWorkerPhone() { companyId, personId }: WorkerPhone,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(requestTextSchema)) { text }: { text: string },
  ): Promise<void> {
    return this.requests.complete(companyId, id, text, personId);
  }

  @Get(':id/copy')
  async copy(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return draw(await this.copies.forOwner(phone, id));
  }
}
