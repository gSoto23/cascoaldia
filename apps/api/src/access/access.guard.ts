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

const ADMINISTRATORS = Symbol('ADMINISTRATORS');

/** Opens a route, or all of a controller, to anyone. Without it, a route needs a session and a company. */
export const Public = () => SetMetadata(PUBLIC, true);

/** Only for who runs the platform, with the second step. A manager cannot enter. */
export const ForAdministrators = () => SetMetadata(ADMINISTRATORS, true);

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
    const marked = (key: symbol) =>
      this.reflector.getAllAndOverride<boolean | undefined>(key, [
        context.getHandler(),
        context.getClass(),
      ]);
    if (marked(PUBLIC)) return true;
    const request = context.switchToHttp().getRequest<ManagerRequest>();
    if (marked(ADMINISTRATORS)) {
      await this.access.requireAdministrator(request.headers);
      return true;
    }
    request.manager = await this.access.identify(request.headers);
    return true;
  }
}
