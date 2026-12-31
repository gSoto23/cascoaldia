import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

const WINDOW = 15 * 60_000;
const MAX_FAILURES = 20;

/** One house or phone has a whole /64 of IPv6, so the first half is who they are. */
export function networkOf(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address;
  const [head = '', tail] = address.split('::');
  const start = head.split(':').filter(Boolean);
  const end = tail?.split(':').filter(Boolean) ?? [];
  const zeros = tail === undefined ? 0 : 8 - start.length - end.length;
  return [...start, ...Array<string>(Math.max(0, zeros)).fill('0'), ...end].slice(0, 4).join(':');
}

/**
 * Failed tries from one network address, so nobody tries the same PIN on a whole plant. In memory:
 * there is one server, and each person's own limit is in the database.
 */
export class SignInLimit {
  private failures = new Map<string, { count: number; until: number }>();

  async run<T>(request: Request, signIn: () => Promise<T>): Promise<T> {
    // Caddy writes it, and drops whatever the visitor sent.
    const address = networkOf(
      request.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? request.ip ?? '',
    );
    const now = Date.now();
    for (const [key, { until }] of this.failures) if (until < now) this.failures.delete(key);
    const own = this.failures.get(address) ?? { count: 0, until: now + WINDOW };
    if (own.count >= MAX_FAILURES) {
      throw new HttpException('Too many tries', HttpStatus.TOO_MANY_REQUESTS);
    }
    // Counted before it runs, so many at once do not get past.
    own.count += 1;
    this.failures.set(address, own);
    try {
      const result = await signIn();
      own.count -= 1;
      return result;
    } catch (error) {
      // A failure of the server is not a wrong PIN.
      if (!(error instanceof UnauthorizedException)) own.count -= 1;
      throw error;
    }
  }
}
