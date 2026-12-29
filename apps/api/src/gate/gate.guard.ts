import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { LINK_HEADER } from '@radarepp/schema';
import type { Request } from 'express';
import { type Phone, PhonesService } from './phones.service.js';

type PhoneRequest = Request & { phone: Phone };

export const CurrentPhone = createParamDecorator(
  (_: unknown, context): Phone => context.switchToHttp().getRequest<PhoneRequest>().phone,
);

/** Opens only what the gate needs, and only while the phone stays connected. */
@Injectable()
export class GateGuard implements CanActivate {
  constructor(@Inject(PhonesService) private readonly phones: PhonesService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PhoneRequest>();
    request.phone = await this.phones.open(request.get(LINK_HEADER) ?? '');
    return true;
  }
}
