import { Logger } from '@nestjs/common';
import pg from 'pg';

/** A connection may break while nobody uses it, like when AWS updates the database. */
export function openPool(connectionString: string, max?: number): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max,
    // With too many at once, an answer that says no is better than a line that only grows: the
    // phones of the gate keep what they have and try again.
    connectionTimeoutMillis: 10_000,
  });
  // Without this, Node ends the whole process. The pool opens another one by itself.
  pool.on('error', (error) => {
    new Logger('Database').error(`A connection broke: ${error.message}`);
  });
  return pool;
}
