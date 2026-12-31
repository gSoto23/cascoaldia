import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { FACE_VERSION, PHONE_DAYS, TERMS_VERSION } from '@radarepp/schema';
import { and, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Database, type Transaction } from '../db/database.js';
import { ENV, type Env } from '../env.js';
import { newToken, readToken } from '../link-token.js';
import { facePermissions, joinRequests, workerPhones, workerPins, workerTerms } from './schema.js';

/** After these, only a new link opens the profile. A phone that is already in goes on. */
const MAX_FAILURES = 5;

/** A phone that remembers one person of one company. */
export interface WorkerPhone {
  id: string;
  companyId: string;
  personId: string;
}

/** PINs, phones and accepted terms. It knows people only by id. */
@Injectable()
export class PinsService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** The previous PIN and the phones that used it stop working. */
  async set(tx: Transaction, personId: string, pin: string): Promise<void> {
    await this.close(tx, personId);
    await tx.insert(workerPins).values({ personId, pinHash: this.hash(personId, pin) });
  }

  /** Counts the try before looking at it, so many at once do not get more than the limit. */
  async check(tx: Transaction, personId: string, pin: string): Promise<boolean> {
    const own = eq(workerPins.personId, personId);
    const [found] = await tx
      .update(workerPins)
      .set({ failures: sql`${workerPins.failures} + 1` })
      .where(and(own, lt(workerPins.failures, MAX_FAILURES)))
      .returning({ pinHash: workerPins.pinHash });
    const right =
      found !== undefined &&
      timingSafeEqual(Buffer.from(found.pinHash), Buffer.from(this.hash(personId, pin)));
    if (right) await tx.update(workerPins).set({ failures: 0 }).where(own);
    return right;
  }

  async has(tx: Transaction, personId: string): Promise<boolean> {
    return (await tx.$count(workerPins, eq(workerPins.personId, personId))) > 0;
  }

  /** Which of these people have a PIN. */
  async among(tx: Transaction, personIds: string[]): Promise<Set<string>> {
    const found = await tx
      .select({ personId: workerPins.personId })
      .from(workerPins)
      .where(inArray(workerPins.personId, personIds));
    return new Set(found.map(({ personId }) => personId));
  }

  /** The token is shown once, to the phone that will keep it. */
  async connect(tx: Transaction, companyId: string, personId: string): Promise<string> {
    const { token, tokenHash } = newToken(companyId);
    await tx
      .delete(workerPhones)
      .where(and(eq(workerPhones.personId, personId), lt(workerPhones.expiresAt, new Date())));
    const expiresAt = new Date(Date.now() + PHONE_DAYS * 86_400_000);
    await tx.insert(workerPhones).values({ personId, tokenHash, expiresAt });
    return token;
  }

  async open(token: string): Promise<WorkerPhone> {
    const read = readToken(token);
    if (!read) throw new UnauthorizedException();
    const { companyId, tokenHash } = read;
    const [phone] = await this.database.withCompany(companyId, (tx) =>
      tx
        .select({ id: workerPhones.id, personId: workerPhones.personId })
        .from(workerPhones)
        .where(and(eq(workerPhones.tokenHash, tokenHash), gt(workerPhones.expiresAt, new Date()))),
    );
    if (!phone) throw new UnauthorizedException();
    return { companyId, ...phone };
  }

  async disconnect({ companyId, id }: WorkerPhone): Promise<void> {
    await this.database.withCompany(companyId, (tx) =>
      tx.delete(workerPhones).where(eq(workerPhones.id, id)),
    );
  }

  /** Nobody enters as this person until there is a new PIN. What was accepted stays. */
  async close(tx: Transaction, personId: string): Promise<void> {
    await tx.delete(workerPhones).where(eq(workerPhones.personId, personId));
    await tx.delete(workerPins).where(eq(workerPins.personId, personId));
    await tx.delete(joinRequests).where(eq(joinRequests.personId, personId));
  }

  async accept(tx: Transaction, personId: string, version: string): Promise<void> {
    await tx.insert(workerTerms).values({ personId, version }).onConflictDoNothing();
  }

  async accepted(tx: Transaction, personId: string): Promise<boolean> {
    const found = await tx.$count(
      workerTerms,
      and(eq(workerTerms.personId, personId), eq(workerTerms.version, TERMS_VERSION)),
    );
    return found > 0;
  }

  async allowFace(tx: Transaction, personId: string, allowed: boolean): Promise<void> {
    await tx
      .update(facePermissions)
      .set({ withdrawnAt: new Date() })
      .where(and(eq(facePermissions.personId, personId), isNull(facePermissions.withdrawnAt)));
    if (allowed) await tx.insert(facePermissions).values({ personId, version: FACE_VERSION });
  }

  /** Who lets the station compare their face, with the text of today. */
  async facesAllowed(tx: Transaction): Promise<Set<string>> {
    const found = await tx
      .select({ personId: facePermissions.personId })
      .from(facePermissions)
      .where(and(eq(facePermissions.version, FACE_VERSION), isNull(facePermissions.withdrawnAt)));
    return new Set(found.map(({ personId }) => personId));
  }

  /** What is kept about how someone enters, and what they accepted. The PIN cannot be read. */
  async kept(tx: Transaction, personId: string) {
    const [pin] = await tx
      .select({ createdAt: workerPins.createdAt })
      .from(workerPins)
      .where(eq(workerPins.personId, personId));
    return {
      pinCreatedAt: pin?.createdAt ?? null,
      phones: await tx
        .select({ createdAt: workerPhones.createdAt, expiresAt: workerPhones.expiresAt })
        .from(workerPhones)
        .where(eq(workerPhones.personId, personId))
        .orderBy(workerPhones.createdAt),
      terms: await tx
        .select({ version: workerTerms.version, acceptedAt: workerTerms.acceptedAt })
        .from(workerTerms)
        .where(eq(workerTerms.personId, personId))
        .orderBy(workerTerms.acceptedAt),
      faces: await tx
        .select({
          version: facePermissions.version,
          acceptedAt: facePermissions.acceptedAt,
          withdrawnAt: facePermissions.withdrawnAt,
        })
        .from(facePermissions)
        .where(eq(facePermissions.personId, personId))
        .orderBy(facePermissions.acceptedAt),
    };
  }

  private hash(personId: string, pin: string): string {
    return createHmac('sha256', this.env.AUTH_SECRET)
      .update(`worker-pin:${personId}:${pin}`)
      .digest('hex');
  }
}
