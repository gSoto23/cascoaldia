import {
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import { LINK_HEADER } from '@radarepp/schema';
import type { Response } from 'express';
import { tap } from 'rxjs';

const WEEK = 7 * 24 * 60 * 60;

/** Only on a good answer: a `@Header` would also keep the one that says no. */
class Kept implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      tap(() => {
        context
          .switchToHttp()
          .getResponse<Response>()
          .set({
            'Cache-Control': `private, max-age=${WEEK}`,
            Vary: `Cookie, ${LINK_HEADER}`,
          });
      }),
    );
  }
}

/**
 * The browser keeps this image and does not ask again. The address has to change with the image.
 * Whoever signs in later on the same browser does not get what another person left.
 */
export const KeptByBrowser = () => UseInterceptors(Kept);
