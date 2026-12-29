import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate as applyMigrations } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

/**
 * Runs as the database owner. Roles come first because the migrations grant rights to them, and
 * live here because their passwords come from the environment and cannot be written in SQL files.
 */
export async function migrate(ownerUrl: string, roleUrls: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    for (const roleUrl of roleUrls) await ensureRole(client, new URL(roleUrl));
    await applyMigrations(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}

async function ensureRole(client: pg.Client, { username, password }: URL): Promise<void> {
  const role = client.escapeIdentifier(decodeURIComponent(username));
  const secret = client.escapeLiteral(decodeURIComponent(password));
  const { rowCount } = await client.query('select 1 from pg_roles where rolname = $1', [username]);
  if (!rowCount) await client.query(`create role ${role}`);
  await client.query(`alter role ${role} login password ${secret}`);
}
