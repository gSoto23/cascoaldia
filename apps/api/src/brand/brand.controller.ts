import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Put,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { type Brand, type BrandInput, brandInputSchema } from '@radarepp/schema';
import type { Request } from 'express';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { KeptByBrowser } from '../files/kept.js';
import { readFile } from '../files/body.js';
import { Validate } from '../validate.js';
import { BrandService } from './brand.service.js';

@Controller('brand')
export class BrandController {
  constructor(@Inject(BrandService) private readonly brand: BrandService) {}

  @Get()
  one(@CurrentManager() { companyId }: Manager): Promise<Brand> {
    return this.brand.one(companyId);
  }

  @Put()
  @HttpCode(204)
  save(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(brandInputSchema)) input: BrandInput,
  ): Promise<void> {
    return this.brand.save(companyId, input);
  }

  @Get('logo')
  @KeptByBrowser()
  async logo(@CurrentManager() { companyId }: Manager): Promise<StreamableFile> {
    return new StreamableFile(await this.brand.logo(companyId), { type: 'image/png' });
  }

  @Put('logo')
  @HttpCode(204)
  async setLogo(@CurrentManager() { companyId }: Manager, @Req() request: Request): Promise<void> {
    // The browser already reduced it.
    await this.brand.setLogo(companyId, await readFile(request, 2));
  }

  @Delete('logo')
  @HttpCode(204)
  removeLogo(@CurrentManager() { companyId }: Manager): Promise<void> {
    return this.brand.removeLogo(companyId);
  }
}
