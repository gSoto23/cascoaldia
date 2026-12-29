import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Conflict } from '@radarepp/schema';
import { DrizzleQueryError } from 'drizzle-orm';

/** Turns what the database refused into an answer: a repeated value, an unknown reference or a missing value. */
export function explain(duplicate: Conflict['code']) {
  return (error: unknown): never => {
    const cause = error instanceof DrizzleQueryError ? error.cause : error;
    const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
    if (code === '23505') throw new ConflictException({ code: duplicate } satisfies Conflict);
    if (code === '23503' || code === '23514') throw new BadRequestException();
    throw error;
  };
}
