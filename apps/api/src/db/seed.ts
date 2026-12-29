import { hashPassword } from 'better-auth/crypto';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { account, companies, managers, user } from '../access/schema.js';

export const plants = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Planta Ejemplo' },
  { id: '00000000-0000-4000-8000-000000000002', name: 'Planta Demostración' },
] as const;

/** Invented data for local work. Running it again changes nothing. */
export async function seed(ownerUrl: string, password: string): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const db = drizzle(client);
    await db
      .insert(companies)
      .values([...plants])
      .onConflictDoNothing();
    await createManager(db, {
      name: 'Karla Méndez',
      email: 'encargada@planta-ejemplo.test',
      password,
      companyId: plants[0].id,
    });
    await createManager(db, {
      name: 'Marco Solano',
      email: 'encargado@planta-demostracion.test',
      password,
      companyId: plants[1].id,
    });
  } finally {
    await client.end();
  }
}

interface NewManager {
  name: string;
  email: string;
  password: string;
  companyId?: string;
}

/** Needs the owner connection. Does nothing when the email already exists. */
export async function createManager(
  db: NodePgDatabase,
  { name, email, password, companyId }: NewManager,
): Promise<void> {
  const hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(user)
      .values({ name, email, emailVerified: true })
      .onConflictDoNothing()
      .returning();
    if (!created) return;
    await tx.insert(account).values({
      userId: created.id,
      accountId: created.id,
      providerId: 'credential',
      password: hash,
    });
    if (companyId) await tx.insert(managers).values({ userId: created.id, companyId });
  });
}
