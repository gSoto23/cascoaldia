import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  type Conflict,
  type Join,
  JOIN_DAYS,
  type JoinApproval,
  type JoinInput,
  type Joins,
  MAX_JOINS,
} from '@radarepp/schema';
import { and, eq, lt } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { AccessService } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { newToken, readToken } from '../link-token.js';
import { PeopleService } from '../people/people.service.js';
import { PinsService } from './pins.service.js';
import { ProfileService } from './profile.service.js';
import { joinRequests } from './schema.js';

/** Who scans the poster and has no PIN yet. The manager says who enters. */
@Injectable()
export class JoinService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(PinsService) private readonly pins: PinsService,
    @Inject(ProfileService) private readonly profiles: ProfileService,
  ) {}

  /** The answer never says if that cédula is on the list. */
  ask(companyId: string, input: JoinInput): Promise<{ token: string }> {
    return this.inside(companyId, async (tx) => {
      if ((await tx.$count(joinRequests, eq(joinRequests.state, 'waiting'))) >= MAX_JOINS) {
        throw new ConflictException({ code: 'JOINS_FULL' } satisfies Conflict);
      }
      const { token, tokenHash } = newToken(companyId);
      const code = String(randomInt(10_000)).padStart(4, '0');
      await tx.insert(joinRequests).values({ ...input, tokenHash, code });
      return { token };
    });
  }

  see(token: string): Promise<Join> {
    return this.withPhone(token, async (tx, { name, code, state }) => ({
      plant: (await this.access.company(tx))?.name ?? '',
      name,
      code,
      state,
    }));
  }

  /** Only the phone that was approved. Choosing the PIN erases what it asked. */
  createPin(token: string, pin: string): Promise<{ token: string }> {
    return this.withPhone(token, async (tx, { companyId, personId }) => {
      if (!personId) throw new UnauthorizedException();
      return this.profiles.choosePin(tx, { companyId, personId }, pin);
    });
  }

  list(companyId: string): Promise<Joins> {
    return this.inside(companyId, async (tx) => {
      const waiting = await tx
        .select()
        .from(joinRequests)
        .where(eq(joinRequests.state, 'waiting'))
        .orderBy(joinRequests.createdAt);
      const known = await this.people.byIdNumbers(
        tx,
        waiting.map((one) => one.idNumber),
      );
      const withPin = await this.pins.among(
        tx,
        [...known.values()].map((one) => one.id),
      );
      return {
        joins: waiting.map(({ id, name, idNumber, code }) => {
          const person = known.get(idNumber);
          return {
            id,
            name,
            idNumber,
            code,
            person: person ? { ...person, hasPin: withPin.has(person.id) } : null,
          };
        }),
      };
    });
  }

  approve(companyId: string, id: string, { positionId }: JoinApproval): Promise<{ id: string }> {
    return this.inside(companyId, async (tx) => {
      const { idNumber, name } = await this.waiting(tx, id);
      let personId = await this.people.byIdNumber(tx, idNumber);
      if (!personId) {
        if (!positionId) throw new BadRequestException();
        personId = await this.people.join(tx, { idNumber, name, positionId });
      }
      await tx
        .update(joinRequests)
        .set({ state: 'approved', personId })
        .where(eq(joinRequests.id, id));
      return { id: personId };
    });
  }

  async refuse(companyId: string, id: string): Promise<void> {
    await this.inside(companyId, async (tx) => {
      await this.waiting(tx, id);
      await tx.update(joinRequests).set({ state: 'refused' }).where(eq(joinRequests.id, id));
    });
  }

  private async waiting(tx: Transaction, id: string) {
    const [found] = await tx
      .select()
      .from(joinRequests)
      .where(and(eq(joinRequests.id, id), eq(joinRequests.state, 'waiting')))
      .for('update');
    if (!found) throw new NotFoundException();
    return found;
  }

  private withPhone<T>(
    token: string,
    work: (tx: Transaction, request: typeof joinRequests.$inferSelect) => Promise<T>,
  ): Promise<T> {
    const read = readToken(token);
    if (!read) throw new UnauthorizedException();
    return this.inside(read.companyId, async (tx) => {
      const [found] = await tx
        .select()
        .from(joinRequests)
        .where(eq(joinRequests.tokenHash, read.tokenHash))
        .for('update');
      if (!found) throw new UnauthorizedException();
      return work(tx, found);
    });
  }

  /** Nothing old is ever seen: it is erased first. */
  private inside<T>(companyId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.database.withCompany(companyId, async (tx) => {
      const oldest = new Date(Date.now() - JOIN_DAYS * 86_400_000);
      await tx.delete(joinRequests).where(lt(joinRequests.createdAt, oldest));
      return work(tx);
    });
  }
}
