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
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import {
  type Approval,
  approvalSchema,
  type ContractorDetail,
  type ContractorInput,
  contractorInputSchema,
  type Contractors,
  type DocumentUpload,
  documentUploadSchema,
  type PermitInput,
  permitInputSchema,
  type Permits,
  returnSchema,
  type WorkerInput,
  workerInputSchema,
  MAX_DOCUMENT_MEGABYTES,
} from '@radarepp/schema';
import type { Request } from 'express';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { readFile } from '../files/body.js';
import { Validate } from '../validate.js';
import { ContractorsService } from './contractors.service.js';

@Controller()
export class ContractorsController {
  constructor(@Inject(ContractorsService) private readonly contractors: ContractorsService) {}

  @Get('contractors')
  list(@CurrentManager() { companyId }: Manager): Promise<Contractors> {
    return this.contractors.list(companyId);
  }

  @Post('contractors')
  async add(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(contractorInputSchema)) input: ContractorInput,
  ) {
    return { id: await this.contractors.save(companyId, input) };
  }

  @Get('permits')
  permits(@CurrentManager() { companyId }: Manager): Promise<Permits> {
    return this.contractors.permits(companyId);
  }

  @Get('contractors/:id')
  detail(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ContractorDetail> {
    return this.contractors.detail(companyId, id);
  }

  @Put('contractors/:id')
  async change(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(contractorInputSchema)) input: ContractorInput,
  ) {
    return { id: await this.contractors.save(companyId, input, id) };
  }

  @Post('contractors/:id/link')
  createLink(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ token: string; expiresOn: string }> {
    return this.contractors.createLink(companyId, id);
  }

  @Delete('contractors/:id/link')
  @HttpCode(204)
  removeLink(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.contractors.removeLink(companyId, id);
  }

  @Post('contractors/:id/documents')
  async addDocument(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) contractorId: string,
    @Query(new Validate(documentUploadSchema)) upload: DocumentUpload,
    @Req() request: Request,
  ) {
    const holder = { companyId, contractorId };
    return {
      id: await this.contractors.addDocument(
        holder,
        upload,
        await readFile(request, MAX_DOCUMENT_MEGABYTES),
      ),
    };
  }

  @Post('contractors/:id/workers')
  async addWorker(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) contractorId: string,
    @Body(new Validate(workerInputSchema)) input: WorkerInput,
  ) {
    return { id: await this.contractors.addWorker({ companyId, contractorId }, input) };
  }

  /** A PDF from outside is only downloaded, never opened inside the app. */
  @Get('contractor-documents/:id/file')
  async document(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { body, type } = await this.contractors.document(companyId, id);
    const disposition =
      type === 'application/pdf' ? 'attachment; filename="documento.pdf"' : 'inline';
    return new StreamableFile(body, { type, disposition });
  }

  @Post('contractor-documents/:id/approval')
  @HttpCode(204)
  approve(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(approvalSchema)) input: Approval,
  ): Promise<void> {
    return this.contractors.approve(manager, id, input);
  }

  @Post('contractor-documents/:id/return')
  @HttpCode(204)
  returnDocument(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(returnSchema)) { reason }: { reason: string },
  ): Promise<void> {
    return this.contractors.returnDocument(manager, id, reason);
  }

  @Put('contractor-workers/:id/permit')
  @HttpCode(204)
  authorize(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(permitInputSchema)) input: PermitInput,
  ): Promise<void> {
    return this.contractors.authorize(manager, id, input);
  }

  @Delete('contractor-workers/:id')
  @HttpCode(204)
  removeWorker(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.contractors.removeWorker(companyId, id);
  }
}
