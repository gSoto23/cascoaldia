import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  StreamableFile,
} from '@nestjs/common';
import {
  type Catalog,
  type CorrectionInput,
  correctionInputSchema,
  type DeliveryInput,
  deliveryInputSchema,
  type EquipmentInput,
  equipmentInputSchema,
  type PositionInput,
  positionInputSchema,
} from '@radarepp/schema';
import { AlsoForWarehouse, CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { PeopleService } from '../people/people.service.js';
import { Validate } from '../validate.js';
import { EquipmentService } from './equipment.service.js';

@Controller()
export class EquipmentController {
  constructor(
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
    @Inject(PeopleService) private readonly people: PeopleService,
  ) {}

  @AlsoForWarehouse()
  @Get('catalog')
  catalog(@CurrentManager() { companyId }: Manager): Promise<Catalog> {
    return this.equipment.catalog(companyId);
  }

  @Post('equipment')
  async addEquipment(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(equipmentInputSchema)) input: EquipmentInput,
  ) {
    return { id: await this.equipment.saveEquipment(companyId, input) };
  }

  @Put('equipment/:id')
  async changeEquipment(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(equipmentInputSchema)) input: EquipmentInput,
  ) {
    return { id: await this.equipment.saveEquipment(companyId, input, id) };
  }

  @Post('positions')
  async addPosition(
    @CurrentManager() { companyId }: Manager,
    @Body(new Validate(positionInputSchema)) input: PositionInput,
  ) {
    return { id: await this.equipment.savePosition(companyId, input) };
  }

  @Put('positions/:id')
  async changePosition(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(positionInputSchema)) input: PositionInput,
  ) {
    return { id: await this.equipment.savePosition(companyId, input, id) };
  }

  @AlsoForWarehouse()
  @Post('deliveries')
  @HttpCode(204)
  deliver(
    @CurrentManager() manager: Manager,
    @Body(new Validate(deliveryInputSchema)) input: DeliveryInput,
  ): Promise<void> {
    return this.people.deliverEquipment(manager, input);
  }

  @Get('deliveries/:id/signature')
  async signature(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.equipment.signature(companyId, id), { type: 'image/png' });
  }

  @Post('deliveries/:id/correction')
  @HttpCode(204)
  correct(
    @CurrentManager() manager: Manager,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new Validate(correctionInputSchema)) { reason }: CorrectionInput,
  ): Promise<void> {
    return this.equipment.correct(manager, id, reason);
  }
}
