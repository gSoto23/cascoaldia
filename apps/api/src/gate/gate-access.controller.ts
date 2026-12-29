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
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  type Connection,
  type EntriesInput,
  entriesInputSchema,
  type GateList,
  LINK_HEADER,
} from '@radarepp/schema';
import { Public } from '../access/access.guard.js';
import { Validate } from '../validate.js';
import { CurrentPhone, GateGuard } from './gate.guard.js';
import { GateService } from './gate.service.js';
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
  constructor(@Inject(GateService) private readonly gate: GateService) {}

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

  @Post('entries')
  @HttpCode(204)
  record(
    @CurrentPhone() phone: Phone,
    @Body(new Validate(entriesInputSchema)) { entries }: EntriesInput,
  ): Promise<void> {
    return this.gate.record(phone, entries);
  }
}
