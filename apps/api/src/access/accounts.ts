import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { companies, managers } from './schema.js';

/** The company an address belongs to. Without one, it is the address of the platform. */
export function slugAt(appUrl: string, host = ''): string | undefined {
  const platform = `.${new URL(appUrl).host}`;
  const asked = host.toLowerCase();
  return asked.endsWith(platform) ? asked.slice(0, -platform.length) : undefined;
}

export function addressOf(appUrl: string, slug: string): string {
  const { protocol, host } = new URL(appUrl);
  return `${protocol}//${slug}.${host}`;
}

/** Where someone works, and as what. Who runs the platform works for no company. */
export async function accountOf(db: NodePgDatabase, userId: string) {
  const [account] = await db
    .select({
      companyId: companies.id,
      slug: companies.slug,
      active: companies.active,
      role: managers.role,
    })
    .from(managers)
    .innerJoin(companies, eq(companies.id, managers.companyId))
    .where(eq(managers.userId, userId));
  return account;
}
