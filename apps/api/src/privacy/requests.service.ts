import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ANSWER_DAYS,
  type Conflict,
  type DataRequest,
  type DataRequests,
  MAX_OPEN_REQUESTS,
  type OwnRequest,
  ownRequestSchema,
  type OwnRequestInput,
  type RequestAnswer,
  type RequestDetail,
  type RequestInput,
} from '@radarepp/schema';
import { and, desc, eq, isNotNull, isNull, type SQL, sql } from 'drizzle-orm';
import { AccessService, type Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { MailService } from '../mail.service.js';
import { PeopleService } from '../people/people.service.js';
import { addWorkingDays, today } from '../today.js';
import { dataRequests } from './schema.js';

/** The list shows only the last ones. Those that wait are always there. */
const LAST = 200;

type Row = typeof dataRequests.$inferSelect;
type New = Omit<typeof dataRequests.$inferInsert, 'companyId'>;
type Change = Partial<New>;

/** One person, in their company. */
interface Owner {
  companyId: string;
  personId: string;
}

const isOpen = isNull(dataRequests.outcome);
const isWaiting = and(isOpen, isNotNull(dataRequests.question), isNull(dataRequests.reply));

/** What people ask about their own data, and until when there is to answer. */
@Injectable()
export class RequestsService {
  private readonly logger = new Logger(RequestsService.name);

  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  async list(companyId: string): Promise<DataRequests> {
    const found = await this.database.withCompany(companyId, (tx) => this.read(tx));
    const order = { open: 0, waiting: 1, done: 2, refused: 2 };
    return {
      today: today(),
      requests: found.sort((a, b) => {
        const apart = order[a.state] - order[b.state];
        if (apart !== 0 || order[a.state] === 2) return apart;
        return a.dueOn.localeCompare(b.dueOn);
      }),
    };
  }

  one(companyId: string, id: string): Promise<RequestDetail> {
    return this.database.withCompany(companyId, async (tx) => {
      const request = await this.require(tx, id);
      const { personId } = request;
      const active = personId !== null && (await this.people.active(tx, personId)) !== undefined;
      return { today: today(), request, active };
    });
  }

  /** For the copy, inside its transaction. */
  of(tx: Transaction, personId: string): Promise<DataRequest[]> {
    return this.read(tx, eq(dataRequests.personId, personId));
  }

  async own({ companyId, personId }: Owner): Promise<{ requests: OwnRequest[] }> {
    const found = await this.database.withCompany(companyId, (tx) => this.of(tx, personId));
    // Read again field by field: who answered does not leave.
    return { requests: found.map((request) => ownRequestSchema.parse(request)) };
  }

  async ask({ companyId, personId }: Owner, input: OwnRequestInput): Promise<void> {
    const receivedOn = today();
    const isNew = await this.database.withCompany(companyId, async (tx) => {
      const person = await this.people.active(tx, personId);
      if (!person) throw new NotFoundException();
      return this.add(tx, { ...input, personId, name: person.name, receivedOn });
    });
    if (isNew) this.tell(companyId, addWorkingDays(receivedOn, ANSWER_DAYS));
  }

  /** The name of someone on the list is the one of the list. */
  async register({ companyId, name: registeredBy }: Manager, input: RequestInput): Promise<void> {
    const { id, personId, name, kind, detail, contact, receivedOn } = input;
    if (receivedOn > today()) throw new BadRequestException();
    await this.database.withCompany(companyId, async (tx) => {
      const listed = personId && (await this.people.names(tx, [personId])).get(personId);
      if (personId && !listed) throw new BadRequestException();
      const row = { id, personId, kind, detail, contact, receivedOn, registeredBy };
      await this.add(tx, { ...row, name: listed || name });
    });
  }

  askForMore(companyId: string, id: string, question: string): Promise<void> {
    return this.change(companyId, id, and(isOpen, isNull(dataRequests.question)), {
      question,
      askedOn: today(),
    });
  }

  /** From the profile, or from the manager who received it. */
  complete(companyId: string, id: string, reply: string, personId?: string): Promise<void> {
    const change = { reply, repliedOn: today() };
    return this.change(companyId, id, isWaiting, change, personId);
  }

  answer(manager: Manager, id: string, { outcome, text }: RequestAnswer): Promise<void> {
    return this.change(manager.companyId, id, isOpen, {
      outcome,
      answer: text,
      answeredBy: manager.name,
      answeredOn: today(),
    });
  }

  /** False when it was already saved: the phone sent it again after losing the answer. */
  private async add(tx: Transaction, row: New): Promise<boolean> {
    if (row.personId) {
      // One at a time for each person, or many at once would pass the limit.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${row.personId}, 1))`);
      const mine = eq(dataRequests.personId, row.personId);
      if (await tx.$count(dataRequests, and(mine, eq(dataRequests.id, row.id)))) return false;
      if ((await tx.$count(dataRequests, and(mine, isOpen))) >= MAX_OPEN_REQUESTS) {
        throw conflict('REQUESTS_FULL');
      }
    }
    const saved = await tx
      .insert(dataRequests)
      .values(row)
      .onConflictDoNothing()
      .returning({ id: dataRequests.id });
    return saved.length > 0;
  }

  /** Only while it is as whoever changes it saw it. */
  private async change(
    companyId: string,
    id: string,
    when: SQL | undefined,
    change: Change,
    personId?: string,
  ): Promise<void> {
    await this.database.withCompany(companyId, async (tx) => {
      const saved = await tx
        .update(dataRequests)
        .set(change)
        .where(
          and(
            eq(dataRequests.id, id),
            when,
            personId ? eq(dataRequests.personId, personId) : undefined,
          ),
        )
        .returning({ id: dataRequests.id });
      if (saved.length > 0) return;
      const found = await this.require(tx, id);
      if (personId && found.personId !== personId) throw new NotFoundException();
      throw conflict('REQUEST_CHANGED');
    });
  }

  private async require(tx: Transaction, id: string): Promise<DataRequest> {
    const [found] = await this.read(tx, eq(dataRequests.id, id));
    if (!found) throw new NotFoundException();
    return found;
  }

  private async read(tx: Transaction, where?: SQL): Promise<DataRequest[]> {
    const found = await tx
      .select()
      .from(dataRequests)
      .where(where)
      .orderBy(desc(isOpen), desc(dataRequests.receivedOn), desc(dataRequests.createdAt))
      .limit(LAST);
    return found.map(describe);
  }

  /** The person does not wait for the mail, and a failure there never loses the request. */
  private tell(companyId: string, dueOn: string): void {
    const send = async () => {
      const address = await this.access.addressOf(companyId);
      for (const to of await this.access.managerEmails(companyId)) {
        await this.mail.send({
          to,
          subject: 'Alguien hizo una solicitud sobre sus datos',
          // Who it is stays inside: a mail can be read by others.
          text: `Alguien de tu planta hizo una solicitud sobre sus datos personales.

La ley da ${ANSWER_DAYS} días hábiles para responder: hasta el ${dueOn.split('-').reverse().join('/')}.

Respondela en ${address}/solicitudes

RadarEPP
`,
        });
      }
    };
    send().catch((error: unknown) => {
      this.logger.error('The notice of a request was not sent', describeError(error));
    });
  }
}

function describe(row: Row): DataRequest {
  const state = row.outcome ?? (row.question && !row.reply ? 'waiting' : 'open');
  const from = (state === 'waiting' ? row.askedOn : row.repliedOn) ?? row.receivedOn;
  return {
    id: row.id,
    personId: row.personId,
    name: row.name,
    kind: row.kind,
    detail: row.detail,
    contact: row.contact,
    receivedOn: row.receivedOn,
    registeredBy: row.registeredBy,
    state,
    dueOn: addWorkingDays(from, ANSWER_DAYS),
    question: row.question,
    askedOn: row.askedOn,
    reply: row.reply,
    repliedOn: row.repliedOn,
    answer: row.answer,
    answeredBy: row.answeredBy,
    answeredOn: row.answeredOn,
  };
}

const conflict = (code: Conflict['code']) => new ConflictException({ code } satisfies Conflict);
