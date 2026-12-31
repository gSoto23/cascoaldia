import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

const WINDOW = 15 * 60_000;

/** A whole shift can start from the Wi-Fi of the plant. */
export const FROM_ONE_NETWORK = 100;

/** One house or phone has a whole /64 of IPv6, so the first half is who they are. */
export function networkOf(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address;
  const [head = '', tail] = address.split('::');
  const start = head.split(':').filter(Boolean);
  const end = tail?.split(':').filter(Boolean) ?? [];
  const zeros = tail === undefined ? 0 : 8 - start.length - end.length;
  return [...start, ...Array<string>(Math.max(0, zeros)).fill('0'), ...end].slice(0, 4).join(':');
}

/** Tries from one network address. In memory: there is one server. */
export class NetworkLimit {
  private readonly tries = new Map<string, { count: number; until: number }>();

  constructor(private readonly max: number) {}

  /** Counted before anything runs, so many at once do not get past. */
  take(request: Request): { count: number } {
    // Caddy writes it, and drops whatever the visitor sent.
    const address = networkOf(
      request.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? request.ip ?? '',
    );
    const now = Date.now();
    for (const [key, { until }] of this.tries) if (until < now) this.tries.delete(key);
    const own = this.tries.get(address) ?? { count: 0, until: now + WINDOW };
    if (own.count >= this.max) {
      throw new HttpException('Too many tries', HttpStatus.TOO_MANY_REQUESTS);
    }
    own.count += 1;
    this.tries.set(address, own);
    return own;
  }

  /**
   * Only the failed ones count, so nobody tries the same PIN on a whole plant. Each person's own
   * limit is in the database.
   */
  async signIn<T>(request: Request, signIn: () => Promise<T>): Promise<T> {
    const own = this.take(request);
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
