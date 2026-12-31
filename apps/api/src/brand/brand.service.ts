import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Brand, BrandInput } from '@radarepp/schema';
import { randomUUID } from 'node:crypto';
import { Database, type Transaction } from '../db/database.js';
import { cleanLogo } from '../files/images.js';
import { companyBrands } from './schema.js';

/** The logo and the color of an account, for what is printed. */
@Injectable()
export class BrandService {
  constructor(@Inject(Database) private readonly database: Database) {}

  one(companyId: string): Promise<Brand> {
    return this.database.withCompany(companyId, async (tx) => {
      const [found] = await tx
        .select({ color: companyBrands.color, logoId: companyBrands.logoId })
        .from(companyBrands);
      return found ?? { color: null, logoId: null };
    });
  }

  /** Inside the transaction of a report. */
  async printed(tx: Transaction): Promise<{ color: string | null; logo: Buffer | null }> {
    const [found] = await tx
      .select({ color: companyBrands.color, logo: companyBrands.logo })
      .from(companyBrands);
    return found ?? { color: null, logo: null };
  }

  async logo(companyId: string): Promise<Buffer> {
    const { logo } = await this.database.withCompany(companyId, (tx) => this.printed(tx));
    if (!logo) throw new NotFoundException();
    return logo;
  }

  async save(companyId: string, { color }: BrandInput): Promise<void> {
    await this.set(companyId, { color });
  }

  async setLogo(companyId: string, file: Buffer): Promise<void> {
    await this.set(companyId, { logo: await cleanLogo(file), logoId: randomUUID() });
  }

  async removeLogo(companyId: string): Promise<void> {
    await this.set(companyId, { logo: null, logoId: null });
  }

  private async set(companyId: string, change: Partial<typeof companyBrands.$inferInsert>) {
    await this.database.withCompany(companyId, (tx) =>
      tx
        .insert(companyBrands)
        .values(change)
        .onConflictDoUpdate({ target: companyBrands.companyId, set: change }),
    );
  }
}
