import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Conflict } from '@radarepp/schema';
import pg from 'pg';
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

/** What the pool says when no connection became free in time. */
export function isPoolFull(error: unknown): boolean {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  return (
    cause instanceof Error && cause.message.startsWith('timeout exceeded when trying to connect')
  );
}

/** For the records of the server. A failed query carries the values it had, and those stay out. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'Something that is not an error was thrown';
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  const ofDatabase = error instanceof DrizzleQueryError || cause instanceof pg.DatabaseError;
  if (!ofDatabase) return error.stack ?? error.message;
  const { code = 'without code', constraint = '' } = (cause ?? {}) as Partial<pg.DatabaseError>;
  const query = error instanceof DrizzleQueryError ? error.query : '';
  const places = (error.stack ?? '').split('\n').filter((line) => /^ {4}at /.test(line));
  return [`The database refused a query: ${code} ${constraint}`.trim(), query, ...places]
    .filter(Boolean)
    .join('\n');
}
