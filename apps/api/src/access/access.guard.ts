import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AccessService, type Manager } from './access.service.js';

type ManagerRequest = Request & { manager: Manager };

const PUBLIC = Symbol('PUBLIC');

/** Opens a route, or all of a controller, to anyone. Without it, a route needs a session, a second step and a company. */
export const Public = () => SetMetadata(PUBLIC, true);

export const CurrentManager = createParamDecorator(
  (_: unknown, context): Manager => context.switchToHttp().getRequest<ManagerRequest>().manager,
);

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AccessService) private readonly access: AccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<ManagerRequest>();
    request.manager = await this.access.identify(request.headers);
    return true;
  }
}
