import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { z } from 'zod';
import { lastCopy } from '../system/schema.js';

// Command line entry: `node dist/operations/note-copy.js <done|failed|off>`. The portal shows it.
const { ADMIN_DATABASE_URL } = z.object({ ADMIN_DATABASE_URL: z.url() }).parse(process.env);
const outcome = z.enum(['done', 'failed', 'off']).parse(process.argv[2]);
const client = new pg.Client({ connectionString: ADMIN_DATABASE_URL });
await client.connect();
const toldAt = new Date();
const told = { outcome, toldAt, ...(outcome === 'done' && { doneAt: toldAt }) };
await drizzle(client)
  .insert(lastCopy)
  .values(told)
  .onConflictDoUpdate({ target: lastCopy.id, set: told });
await client.end();
