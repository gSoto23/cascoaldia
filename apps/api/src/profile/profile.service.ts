import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  type Conflict,
  type Emergency,
  type Entrance,
  type ExamInput,
  type ExamResult,
  type Profile,
  type ProfileSignIn,
  type ReplacementInput,
  sizeKindsOf,
  sizeKindSchema,
  type Sizes,
} from '@radarepp/schema';
import { AccessService } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { StationService } from '../gate/station.service.js';
import { type WorkerHolder, WorkerService } from '../induction/worker.service.js';
import { OrdersService } from '../orders/orders.service.js';
import { PeopleService } from '../people/people.service.js';
import { PinsService, type WorkerPhone } from './pins.service.js';

/** The first ones anybody would try. */
function tooEasy(pin: string, idNumber: string | null): boolean {
  const steps = new Set([1, 2, 3].map((i) => Number(pin[i]) - Number(pin[i - 1])));
  const [step] = steps;
  return (steps.size === 1 && Math.abs(step ?? 0) <= 1) || Boolean(idNumber?.includes(pin));
}

/** What a worker sees and does with their own PIN. */
@Injectable()
export class ProfileService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PinsService) private readonly pins: PinsService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(WorkerService) private readonly workers: WorkerService,
    @Inject(OrdersService) private readonly orders: OrdersService,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(StationService) private readonly stations: StationService,
  ) {}

  invited({ companyId, personId }: WorkerHolder) {
    return this.database.withCompany(companyId, (tx) => this.who(tx, personId));
  }

  /** The link serves once: with it, someone else could change the PIN later. */
  createPin(holder: WorkerHolder, pin: string): Promise<{ token: string }> {
    return this.database.withCompany(holder.companyId, async (tx) => {
      const chosen = await this.choosePin(tx, holder, pin);
      if (!(await this.workers.useLink(tx, holder.personId))) throw new UnauthorizedException();
      return chosen;
    });
  }

  /** The same rules from the link, the poster or an approval. */
  async choosePin(tx: Transaction, { companyId, personId }: WorkerHolder, pin: string) {
    await this.who(tx, personId);
    const { idNumber } = await this.people.record(tx, personId);
    if (tooEasy(pin, idNumber)) {
      throw new ConflictException({ code: 'PIN_TOO_EASY' } satisfies Conflict);
    }
    await this.pins.set(tx, personId, pin);
    return { token: await this.pins.connect(tx, companyId, personId) };
  }

  /** What the phone asks for after the cédula. */
  entrance(companyId: string, idNumber: string): Promise<Entrance> {
    return this.database.withCompany(companyId, async (tx) => {
      const personId = await this.people.byIdNumber(tx, idNumber);
      if (!personId) return { next: 'join' };
      return { next: (await this.pins.has(tx, personId)) ? 'pin' : 'choose' };
    });
  }

  /** Whoever is on the list chooses it alone. It replaces the one they forgot. */
  replacePin(companyId: string, { idNumber, pin }: ProfileSignIn): Promise<{ token: string }> {
    return this.database.withCompany(companyId, async (tx) => {
      const personId = await this.people.byIdNumber(tx, idNumber);
      if (!personId) throw new NotFoundException();
      return this.choosePin(tx, { companyId, personId }, pin);
    });
  }

  /** The same answer for an unknown person, a wrong PIN or a blocked one. */
  async signIn(companyId: string, { idNumber, pin }: ProfileSignIn): Promise<{ token: string }> {
    const token = await this.database.withCompany(companyId, async (tx) => {
      const personId = await this.people.byIdNumber(tx, idNumber);
      if (!personId || !(await this.pins.check(tx, personId, pin))) return undefined;
      return this.pins.connect(tx, companyId, personId);
    });
    // Outside, so the failed try is saved.
    if (!token) throw new UnauthorizedException();
    return { token };
  }

  describe({ companyId, personId }: WorkerPhone): Promise<Profile> {
    return this.database.withCompany(companyId, async (tx) => {
      const who = await this.who(tx, personId);
      if (!(await this.pins.accepted(tx, personId))) return { ...who, own: null };
      const person = await this.people.record(tx, personId);
      const { face } = await this.stations.read(tx);
      return {
        ...who,
        own: {
          ...(await this.workers.describe(tx, personId)),
          kind: person.kind,
          badgeCode: person.badgeCode,
          emergency: person.emergency,
          sizes: person.sizes,
          equipment: await this.orders.ownEquipment(tx, person),
          photoId: person.photoId,
          photo: person.proposedPhotoId
            ? 'waiting'
            : person.photoRefused
              ? 'refused'
              : person.photoId
                ? 'approved'
                : 'none',
          face: face ? (await this.pins.facesAllowed(tx)).has(personId) : null,
        },
      };
    });
  }

  async acceptTerms({ companyId, personId }: WorkerPhone, version: string): Promise<void> {
    await this.database.withCompany(companyId, (tx) => this.pins.accept(tx, personId, version));
  }

  async takeExam(phone: WorkerPhone, input: ExamInput): Promise<ExamResult> {
    await this.requireTerms(phone);
    return this.workers.takeExam(phone, input);
  }

  async setEmergency(phone: WorkerPhone, emergency: Emergency): Promise<void> {
    await this.requireTerms(phone);
    await this.people.setEmergency(phone.companyId, phone.personId, emergency);
  }

  /** Only of what their position needs. */
  async setSizes(phone: WorkerPhone, sizes: Sizes): Promise<void> {
    await this.requireTerms(phone);
    const { companyId, personId } = phone;
    await this.database.withCompany(companyId, async (tx) => {
      const person = await this.people.record(tx, personId);
      const needed = sizeKindsOf(await this.orders.ownEquipment(tx, person));
      if (sizeKindSchema.options.some((kind) => sizes[kind] && !needed.includes(kind))) {
        throw new BadRequestException();
      }
      await this.people.setSizes(tx, personId, sizes);
    });
  }

  /** Taking it back always works. Giving it, only where the plant uses it. */
  async allowFace(phone: WorkerPhone, allowed: boolean): Promise<void> {
    await this.requireTerms(phone);
    await this.database.withCompany(phone.companyId, async (tx) => {
      if (allowed && !(await this.stations.read(tx)).face) throw new ForbiddenException();
      await this.pins.allowFace(tx, phone.personId, allowed);
    });
  }

  async askReplacement(phone: WorkerPhone, input: ReplacementInput): Promise<void> {
    await this.requireTerms(phone);
    await this.orders.askReplacement(phone.companyId, phone.personId, input);
  }

  async photo(phone: WorkerPhone): Promise<Buffer> {
    await this.requireTerms(phone);
    return this.people.photo(phone.companyId, phone.personId, 'full');
  }

  async proposePhoto(phone: WorkerPhone, photo: Buffer): Promise<void> {
    await this.requireTerms(phone);
    await this.people.proposePhoto(phone.companyId, phone.personId, photo);
  }

  private async requireTerms({ companyId, personId }: WorkerPhone): Promise<void> {
    const accepted = await this.database.withCompany(companyId, (tx) =>
      this.pins.accepted(tx, personId),
    );
    if (!accepted) throw new ForbiddenException();
  }

  /** Someone who left can no longer enter. */
  private async who(tx: Transaction, personId: string) {
    const person = await this.people.active(tx, personId);
    if (!person) throw new UnauthorizedException();
    const plant = await this.access.company(tx);
    return { plant: plant?.name ?? '', name: person.name };
  }
}
