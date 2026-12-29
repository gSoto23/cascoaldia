import { Logger } from '@nestjs/common';
import pg from 'pg';

/** A connection may break while nobody uses it, like when AWS updates the database. */
export function openPool(connectionString: string, max?: number): pg.Pool {
  const pool = new pg.Pool({ connectionString, max });
  // Without this, Node ends the whole process. The pool opens another one by itself.
  pool.on('error', (error) => {
    new Logger('Database').error(`A connection broke: ${error.message}`);
  });
  return pool;
}
