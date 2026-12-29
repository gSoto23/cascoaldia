import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { companies } from '../access/schema.js';

/** Invented data for local work. Running it again changes nothing. */
export async function seed(ownerUrl: string): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await drizzle(client)
      .insert(companies)
      .values([
        { id: '00000000-0000-4000-8000-000000000001', name: 'Planta Ejemplo' },
        { id: '00000000-0000-4000-8000-000000000002', name: 'Planta Demostración' },
      ])
      .onConflictDoNothing();
  } finally {
    await client.end();
  }
}
