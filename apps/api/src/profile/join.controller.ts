import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import {
  type Join,
  type JoinApproval,
  joinApprovalSchema,
  type JoinInput,
  joinInputSchema,
  type Joins,
  LINK_HEADER,
  newPinSchema,
} from '@radarepp/schema';
import type { Request } from 'express';
import { CurrentManager, Public } from '../access/access.guard.js';
import { AccessService, type Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { JoinService } from './join.service.js';
import { NetworkLimit } from './network-limit.js';

/** A whole shift can ask from the Wi-Fi of the plant. */
const FROM_ONE_NETWORK = 100;

/**
 * Public because it is for who has no PIN yet. It opens nothing by itself: a manager approves it,
 * and only the phone that asked can go on.
 */
@Public()
@Controller('profile/join')
export class JoinController {
  private readonly limit = new NetworkLimit(FROM_ONE_NETWORK);

  constructor(
    @Inject(JoinService) private readonly joining: JoinService,
    @Inject(AccessService) private readonly access: AccessService,
  ) {}

  @Post()
  @HttpCode(200)
  async ask(@Req() request: Request, @Body(new Validate(joinInputSchema)) input: JoinInput) {
    this.limit.take(request);
    const companyId = await this.access.companyAt(request.headers);
    if (!companyId) throw new NotFoundException();
    return this.joining.ask(companyId, input);
  }

  @Get()
  see(@Headers(LINK_HEADER) token = ''): Promise<Join> {
    return this.joining.see(token);
  }

  @Post('pin')
  @HttpCode(200)
  createPin(
    @Headers(LINK_HEADER) token = '',
    @Body(new Validate(newPinSchema)) { pin }: { pin: string },
  ) {
    return this.joining.createPin(token, pin);
  }
}

@Controller('joins')
export class JoinsController {
  constructor(@Inject(JoinService) private readonly joining: JoinService) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<Joins> {
    return this.joining.list(companyId);
  }

  @Post(':id/approval')
  @HttpCode(200)
  approve(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(joinApprovalSchema)) input: JoinApproval,
  ): Promise<{ id: string }> {
    return this.joining.approve(companyId, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  refuse(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.joining.refuse(companyId, id);
  }
}
