import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { LINK_HEADER } from '@radarepp/schema';
import type { Request } from 'express';
import { PinsService, type WorkerPhone } from './pins.service.js';

type PhoneRequest = Request & { workerPhone: WorkerPhone };

export const CurrentWorkerPhone = createParamDecorator(
  (_: unknown, context): WorkerPhone =>
    context.switchToHttp().getRequest<PhoneRequest>().workerPhone,
);

/** Opens only the profile of the person this phone remembers. */
@Injectable()
export class WorkerPhoneGuard implements CanActivate {
  constructor(@Inject(PinsService) private readonly pins: PinsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PhoneRequest>();
    request.workerPhone = await this.pins.open(request.get(LINK_HEADER) ?? '');
    return true;
  }
}
