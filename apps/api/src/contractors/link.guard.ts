import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { LINK_HEADER } from '@radarepp/schema';
import type { Request } from 'express';
import { ContractorsService, type LinkHolder } from './contractors.service.js';

type LinkRequest = Request & { linkHolder: LinkHolder };

export const CurrentLink = createParamDecorator(
  (_: unknown, context): LinkHolder => context.switchToHttp().getRequest<LinkRequest>().linkHolder,
);

/** Opens only what belongs to the contractor of the link. */
@Injectable()
export class LinkGuard implements CanActivate {
  constructor(@Inject(ContractorsService) private readonly contractors: ContractorsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<LinkRequest>();
    request.linkHolder = await this.contractors.openLink(request.get(LINK_HEADER) ?? '');
    return true;
  }
}
