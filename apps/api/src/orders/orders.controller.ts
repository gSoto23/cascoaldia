import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  type Order,
  orderDaysSchema,
  type OrderInput,
  orderInputSchema,
  type Orders,
} from '@radarepp/schema';
import { AlsoForWarehouse, CurrentManager } from '../access/access.guard.js';
import type { Manager } from '../access/access.service.js';
import { Validate } from '../validate.js';
import { OrdersService } from './orders.service.js';

@AlsoForWarehouse()
@Controller('orders')
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}

  @Get()
  list(
    @CurrentManager() { companyId }: Manager,
    @Query('days', new Validate(orderDaysSchema)) days: number,
  ): Promise<Orders> {
    return this.orders.list(companyId, days);
  }

  @Get(':id')
  one(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Order> {
    return this.orders.one(companyId, id);
  }

  @Post()
  @HttpCode(204)
  add(
    @CurrentManager() manager: Manager,
    @Body(new Validate(orderInputSchema)) input: OrderInput,
  ): Promise<void> {
    return this.orders.add(manager, input);
  }

  @Post('replacements/:id/refuse')
  @HttpCode(204)
  refuseReplacement(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.orders.refuseReplacement(companyId, id);
  }

  @Post(':id/cancel')
  @HttpCode(204)
  cancel(
    @CurrentManager() { companyId }: Manager,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.orders.cancel(companyId, id);
  }
}
