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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type ContractorAccess,
  type DocumentUpload,
  documentUploadSchema,
  type WorkerInput,
  workerInputSchema,
  MAX_DOCUMENT_MEGABYTES,
} from '@radarepp/schema';
import type { Request } from 'express';
import { Public } from '../access/access.guard.js';
import { readFile } from '../files/body.js';
import { Validate } from '../validate.js';
import { ContractorsService, type LinkHolder } from './contractors.service.js';
import { CurrentLink, LinkGuard } from './link.guard.js';

/** Public because a contractor has no account: the link they received takes its place. */
@Public()
@UseGuards(LinkGuard)
@Controller('contractor-access')
export class ContractorAccessController {
  constructor(@Inject(ContractorsService) private readonly contractors: ContractorsService) {}

  @Get()
  describe(@CurrentLink() holder: LinkHolder): Promise<ContractorAccess> {
    return this.contractors.describeToContractor(holder);
  }

  @Post('documents')
  @HttpCode(204)
  async addDocument(
    @CurrentLink() holder: LinkHolder,
    @Query(new Validate(documentUploadSchema)) upload: DocumentUpload,
    @Req() request: Request,
  ): Promise<void> {
    await this.contractors.addDocument(
      holder,
      upload,
      await readFile(request, MAX_DOCUMENT_MEGABYTES),
    );
  }

  @Post('workers')
  @HttpCode(204)
  async addWorker(
    @CurrentLink() holder: LinkHolder,
    @Body(new Validate(workerInputSchema)) input: WorkerInput,
  ): Promise<void> {
    await this.contractors.addWorker(holder, input);
  }

  @Delete('workers/:id')
  @HttpCode(204)
  withdrawWorker(
    @CurrentLink() holder: LinkHolder,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.contractors.withdrawWorker(holder, id);
  }
}
