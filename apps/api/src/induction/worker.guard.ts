import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { LINK_HEADER } from '@radarepp/schema';
import type { Request } from 'express';
import { type WorkerHolder, WorkerService } from './worker.service.js';

type WorkerRequest = Request & { worker: WorkerHolder };

export const CurrentWorker = createParamDecorator(
  (_: unknown, context): WorkerHolder => context.switchToHttp().getRequest<WorkerRequest>().worker,
);

/** Opens only what belongs to the person of the link. */
@Injectable()
export class WorkerGuard implements CanActivate {
  constructor(@Inject(WorkerService) private readonly workers: WorkerService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<WorkerRequest>();
    request.worker = await this.workers.openLink(request.get(LINK_HEADER) ?? '');
    return true;
  }
}
