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
  badgeCodeSchema,
  type BadgeOwner,
  type Badges,
  type CheckInput,
  checkInputSchema,
  type ImportResult,
  type ImportRow,
  importSchema,
  type PersonDetail,
  type PersonInput,
  personInputSchema,
  type Roster,
  type RosterQuery,
  rosterQuerySchema,
} from '@radarepp/schema';
import type { Request } from 'express';
import { AlsoForWarehouse, CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { KeptByBrowser } from '../files/kept.js';
import { readFile } from '../files/body.js';
import { Validate } from '../validate.js';
import { PeopleService } from './people.service.js';
import { RosterService } from './roster.service.js';

@Controller('people')
export class PeopleController {
  constructor(
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(RosterService) private readonly roster: RosterService,
  ) {}

  @AlsoForWarehouse()
  @Get()
  list(
    @CurrentManager() manager: Manager,
    @Query(new Validate(rosterQuerySchema)) query: RosterQuery,
  ): Promise<Roster> {
    return this.roster.find(manager, query);
  }

  @Get('badges')
  badges(@CurrentManager() { companyId }: Manager): Promise<Badges> {
    return this.people.badges(companyId);
  }

  /** In the body: the code of a badge does not go in an address. */
  @AlsoForWarehouse()
  @Post('badge')
  @HttpCode(200)
  byBadge(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(badgeCodeSchema)) { code }: { code: string },
  ): Promise<BadgeOwner> {
    return this.people.byBadge(companyId, code);
  }

  @Post()
  async add(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(personInputSchema)) input: PersonInput,
  ) {
    return { id: await this.people.save(companyId, input) };
  }

  @Post('import')
  @HttpCode(200)
  import(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(importSchema)) { rows }: { rows: ImportRow[] },
  ): Promise<ImportResult> {
    return this.people.import(companyId, rows);
  }

  @AlsoForWarehouse()
  @Get(':id')
  detail(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonDetail> {
    return this.people.detail(manager, id);
  }

  @Put(':id')
  async change(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(personInputSchema)) input: PersonInput,
  ) {
    return { id: await this.people.save(companyId, input, id) };
  }

  /** The body is the JPEG itself. */
  @Put(':id/photo')
  @HttpCode(204)
  async setPhoto(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
  ): Promise<void> {
    // The phone already reduced it.
    await this.people.setPhoto(companyId, id, await readFile(request, 2));
  }

  @AlsoForWarehouse()
  @Get(':id/photo')
  @KeptByBrowser()
  async photo(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.people.photo(companyId, id, 'full'), {
      type: 'image/jpeg',
    });
  }

  @AlsoForWarehouse()
  @Get(':id/photo/small')
  @KeptByBrowser()
  async smallPhoto(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.people.photo(companyId, id, 'small'), {
      type: 'image/webp',
    });
  }

  /** One the person sent, before it is approved. */
  @Get(':id/photos/:photoId')
  @KeptByBrowser()
  async proposedPhoto(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.people.proposedPhoto(companyId, id, photoId), {
      type: 'image/jpeg',
    });
  }

  @Post(':id/photos/:photoId/approval')
  @HttpCode(204)
  approvePhoto(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ): Promise<void> {
    return this.people.reviewPhoto(companyId, id, photoId, true);
  }

  @Delete(':id/photos/:photoId')
  @HttpCode(204)
  refusePhoto(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ): Promise<void> {
    return this.people.reviewPhoto(companyId, id, photoId, false);
  }

  @Post(':id/badge')
  @HttpCode(204)
  renewBadge(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.people.renewBadge(companyId, id);
  }

  @Post(':id/checks')
  @HttpCode(204)
  checkEquipment(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(checkInputSchema)) input: CheckInput,
  ): Promise<void> {
    return this.people.checkEquipment(manager, id, input);
  }

  @Post(':id/leave')
  @HttpCode(204)
  leave(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.people.leave(companyId, id);
  }
}
