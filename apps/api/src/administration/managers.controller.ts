import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  type ManagerInput,
  managerInputSchema,
  managerRoleSchema,
  type Managers,
  type Role,
} from '@radarepp/schema';
import { CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { AdministrationService } from './administration.service.js';

/** Who enters the company of who asks. Nobody changes their own access, so someone always stays. */
@Controller('managers')
export class ManagersController {
  constructor(
    @Inject(AdministrationService) private readonly administration: AdministrationService,
  ) {}

  @Get()
  list(@CurrentManager() { companyId }: Manager): Promise<Managers> {
    return this.administration.ofCompany(companyId);
  }

  @Post()
  @HttpCode(204)
  add(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(managerInputSchema)) input: ManagerInput,
  ): Promise<void> {
    return this.administration.addManager(companyId, input);
  }

  @Post(':id/invitation')
  @HttpCode(204)
  invite(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.administration.invite(id, companyId);
  }

  @Put(':id')
  @HttpCode(204)
  setRole(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(managerRoleSchema)) { role }: { role: Role },
  ): Promise<void> {
    if (id === manager.id) throw new ForbiddenException();
    return this.administration.setRole(id, role, manager.companyId);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    if (id === manager.id) throw new ForbiddenException();
    return this.administration.removeManager(id, manager.companyId);
  }
}
