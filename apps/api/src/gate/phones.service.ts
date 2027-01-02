import { Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  type Connection,
  type DeviceReport,
  PAIRING_MINUTES,
  type Pairing,
  type Phones,
} from '@radarepp/schema';
import { and, desc, eq, gt, isNotNull, isNull, or } from 'drizzle-orm';
import { AccessService, type Manager } from '../access/access.service.js';
import { Database } from '../db/database.js';
import { newToken, readToken } from '../link-token.js';
import { gatePhones } from './schema.js';

/** Which phone is asking, and for which company. */
export interface Phone {
  companyId: string;
  phoneId: string;
}

@Injectable()
export class PhonesService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(AccessService) private readonly access: AccessService,
  ) {}

  /** The connected ones, and those whose code still works. */
  list(companyId: string): Promise<Phones> {
    return this.database.withCompany(companyId, async (tx) => {
      const found = await tx
        .select()
        .from(gatePhones)
        .where(
          and(
            isNull(gatePhones.disconnectedAt),
            or(isNotNull(gatePhones.connectedAt), gt(gatePhones.expiresAt, new Date())),
          ),
        )
        .orderBy(desc(gatePhones.createdAt));
      return {
        phones: found.map(({ id, name, connectedAt, lastSeenAt }) => ({
          id,
          name,
          connected: connectedAt !== null,
          lastSeenAt: lastSeenAt?.toISOString() ?? null,
        })),
      };
    });
  }

  async add(manager: Manager, name: string): Promise<Pairing> {
    const { token, tokenHash } = newToken(manager.companyId);
    const expiresAt = new Date(Date.now() + PAIRING_MINUTES * 60_000);
    await this.database.withCompany(manager.companyId, (tx) =>
      tx.insert(gatePhones).values({ name, tokenHash, expiresAt, createdBy: manager.name }),
    );
    return { token };
  }

  async disconnect(companyId: string, id: string): Promise<void> {
    const saved = await this.database.withCompany(companyId, (tx) =>
      tx
        .update(gatePhones)
        .set({ disconnectedAt: new Date() })
        .where(and(eq(gatePhones.id, id), isNull(gatePhones.disconnectedAt)))
        .returning({ id: gatePhones.id }),
    );
    if (saved.length === 0) throw new NotFoundException();
  }

  /** The code of the QR works once: from here on, only the phone knows its token. */
  async connect(code: string): Promise<Connection> {
    const read = readToken(code);
    if (!read) throw new UnauthorizedException();
    const { companyId } = read;
    const { token, tokenHash } = newToken(companyId);
    return this.database.withCompany(companyId, async (tx) => {
      const now = new Date();
      const [phone] = await tx
        .update(gatePhones)
        .set({ tokenHash, connectedAt: now, lastSeenAt: now })
        .where(
          and(
            eq(gatePhones.tokenHash, read.tokenHash),
            isNull(gatePhones.connectedAt),
            isNull(gatePhones.disconnectedAt),
            gt(gatePhones.expiresAt, now),
          ),
        )
        .returning({ name: gatePhones.name });
      const plant = await this.access.company(tx);
      if (!phone || !plant) throw new UnauthorizedException();
      return { token, plant: plant.name, phone: phone.name };
    });
  }

  async open(token: string): Promise<Phone> {
    const read = readToken(token);
    if (!read) throw new UnauthorizedException();
    const { companyId, tokenHash } = read;
    const [phone] = await this.database.withCompany(companyId, (tx) =>
      tx
        .update(gatePhones)
        .set({ lastSeenAt: new Date() })
        .where(
          and(
            eq(gatePhones.tokenHash, tokenHash),
            isNotNull(gatePhones.connectedAt),
            isNull(gatePhones.disconnectedAt),
          ),
        )
        .returning({ id: gatePhones.id }),
    );
    if (!phone) throw new UnauthorizedException();
    return { companyId, phoneId: phone.id };
  }

  /** The guard already wrote when it was here. */
  async report({ companyId, phoneId }: Phone, report: DeviceReport): Promise<void> {
    await this.database.withCompany(companyId, (tx) =>
      tx.update(gatePhones).set(report).where(eq(gatePhones.id, phoneId)),
    );
  }
}
