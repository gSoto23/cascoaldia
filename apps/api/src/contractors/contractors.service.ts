import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { permitProblems } from '@radarepp/rules';
import type {
  Approval,
  ContractorAccess,
  ContractorDetail,
  ContractorInput,
  Contractors,
  DocumentUpload,
  PermitInput,
  Permits,
  WorkerInput,
} from '@radarepp/schema';
import { and, desc, eq, gt, isNotNull, isNull, ne } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { AccessService, type Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { explain } from '../db/errors.js';
import { FilesService } from '../files/files.service.js';
import { type CleanDocument, cleanDocument } from '../files/images.js';
import { newToken, readToken } from '../link-token.js';
import { PeopleService } from '../people/people.service.js';
import { dayOf, today } from '../today.js';
import {
  contractorDocuments,
  contractorLinks,
  contractors,
  contractorWorkers,
  payrollPeople,
} from './schema.js';
import { currentDocument, requirementStates } from './standing.js';

const LINK_DAYS = 30;
/** A link must not let anyone fill the database. */
const MAX_WAITING_WORKERS = 300;

/** Who holds a link: one contractor of one company. */
export interface LinkHolder {
  companyId: string;
  contractorId: string;
}

const documentKey = (companyId: string, id: string) => `${companyId}/documents/${id}`;

@Injectable()
export class ContractorsService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  list(companyId: string): Promise<Contractors> {
    return this.database.withCompany(companyId, async (tx) => ({
      today: today(),
      contractors: (await this.read(tx)).map(({ contractor, states, documents, workers }) => ({
        id: contractor.id,
        name: contractor.name,
        requirements: states,
        workers: workers.filter((worker) => worker.personId).length,
        waiting:
          documents.filter((document) => document.status === 'pending').length +
          workers.filter((worker) => !worker.personId).length,
      })),
    }));
  }

  /** Who may come today, and what stops the rest. */
  permits(companyId: string): Promise<Permits> {
    return this.database.withCompany(companyId, async (tx) => ({
      permits: (await this.read(tx)).flatMap(({ contractor, states, onPayroll, workers }) =>
        workers.flatMap(({ personId, startsOn, endsOn, areas, problems }) =>
          personId && startsOn && endsOn
            ? [
                {
                  personId,
                  contractor: { id: contractor.id, name: contractor.name },
                  startsOn,
                  endsOn,
                  papers: states.map(({ kind, expiresOn }) => ({ kind, expiresOn })),
                  onPayroll: onPayroll.has(personId),
                  areas,
                  problems,
                },
              ]
            : [],
        ),
      ),
    }));
  }

  detail(companyId: string, id: string): Promise<ContractorDetail> {
    return this.database.withCompany(companyId, async (tx) => {
      const [found] = await this.read(tx, id);
      if (!found) throw new NotFoundException();
      const [link] = await tx
        .select({ expiresAt: contractorLinks.expiresAt })
        .from(contractorLinks)
        .where(
          and(eq(contractorLinks.contractorId, id), gt(contractorLinks.expiresAt, new Date())),
        );
      const { contractor, states, documents, workers } = found;
      return {
        today: today(),
        contractor,
        requirements: states,
        documents: documents.map(({ createdAt, ...document }) => ({
          ...document,
          sentOn: dayOf(createdAt),
        })),
        workers,
        linkExpiresOn: link ? dayOf(link.expiresAt) : null,
      };
    });
  }

  /** Everything that was sent and everyone who came, also those who no longer do. */
  async history(tx: Transaction, id: string) {
    const contractor = await this.require(tx, id);
    const documents = await tx
      .select()
      .from(contractorDocuments)
      .where(eq(contractorDocuments.contractorId, id))
      .orderBy(desc(contractorDocuments.createdAt));
    const workers = await tx
      .select()
      .from(contractorWorkers)
      .where(and(eq(contractorWorkers.contractorId, id), isNotNull(contractorWorkers.personId)))
      .orderBy(contractorWorkers.name);
    return { contractor, documents, workers };
  }

  /** The companies someone came with, the last one first. */
  permitsOf(tx: Transaction, personId: string) {
    return tx
      .select({ company: contractors.name, permit: contractorWorkers })
      .from(contractorWorkers)
      .innerJoin(contractors, eq(contractors.id, contractorWorkers.contractorId))
      .where(eq(contractorWorkers.personId, personId))
      .orderBy(desc(contractorWorkers.createdAt));
  }

  /** The approved payrolls where the manager found someone. */
  payrollsOf(tx: Transaction, personId: string) {
    return tx
      .select({ company: contractors.name, receivedAt: contractorDocuments.createdAt })
      .from(payrollPeople)
      .innerJoin(contractorDocuments, eq(contractorDocuments.id, payrollPeople.documentId))
      .innerJoin(contractors, eq(contractors.id, contractorDocuments.contractorId))
      .where(eq(payrollPeople.personId, personId))
      .orderBy(desc(contractorDocuments.createdAt));
  }

  async save(companyId: string, input: ContractorInput, id?: string): Promise<string> {
    const [saved] = await this.database
      .withCompany(companyId, (tx) =>
        id
          ? tx.update(contractors).set(input).where(eq(contractors.id, id)).returning()
          : tx.insert(contractors).values(input).returning(),
      )
      .catch(explain('NAME_TAKEN'));
    if (!saved) throw new NotFoundException();
    return saved.id;
  }

  /** A new link replaces the previous one, which stops working. */
  async createLink(companyId: string, contractorId: string) {
    const { token, tokenHash } = newToken(companyId);
    const link = { tokenHash, expiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000) };
    await this.database.withCompany(companyId, async (tx) => {
      await this.require(tx, contractorId);
      await tx
        .insert(contractorLinks)
        .values({ contractorId, ...link })
        .onConflictDoUpdate({ target: contractorLinks.contractorId, set: link });
    });
    return { token, expiresOn: dayOf(link.expiresAt) };
  }

  async removeLink(companyId: string, contractorId: string): Promise<void> {
    await this.database.withCompany(companyId, (tx) =>
      tx.delete(contractorLinks).where(eq(contractorLinks.contractorId, contractorId)),
    );
  }

  async openLink(token: string): Promise<LinkHolder> {
    const read = readToken(token);
    if (!read) throw new UnauthorizedException();
    const { companyId, tokenHash } = read;
    const [link] = await this.database.withCompany(companyId, (tx) =>
      tx
        .select({ contractorId: contractorLinks.contractorId })
        .from(contractorLinks)
        .where(
          and(eq(contractorLinks.tokenHash, tokenHash), gt(contractorLinks.expiresAt, new Date())),
        ),
    );
    if (!link) throw new UnauthorizedException();
    return { companyId, contractorId: link.contractorId };
  }

  /** Written field by field: nothing of the plant leaves by accident. */
  describeToContractor({ companyId, contractorId }: LinkHolder): Promise<ContractorAccess> {
    return this.database.withCompany(companyId, async (tx) => {
      const [found] = await this.read(tx, contractorId);
      const [link] = await tx
        .select()
        .from(contractorLinks)
        .where(eq(contractorLinks.contractorId, contractorId));
      const plant = await this.access.company(tx);
      if (!found || !link || !plant) throw new UnauthorizedException();
      const { contractor, states, documents, workers } = found;
      return {
        today: today(),
        plant: plant.name,
        contractor: contractor.name,
        linkExpiresOn: dayOf(link.expiresAt),
        requirements: states.map((state) => {
          // The newest comes first.
          const last = documents.find((document) => document.kind === state.kind);
          return {
            ...state,
            waiting: last?.status === 'pending',
            returned: last?.status === 'returned' ? last.reason : null,
          };
        }),
        workers: workers.map(({ id, name, job, endsOn }) => ({ id, name, job, endsOn })),
      };
    });
  }

  /** Waits for the manager. Sending another one replaces what was still waiting. */
  async addDocument(
    { companyId, contractorId }: LinkHolder,
    { kind, expiresOn }: DocumentUpload,
    input: Buffer,
  ): Promise<string> {
    if (expiresOn < today()) throw new BadRequestException();
    const { body, type } = await cleanDocument(input);
    const id = randomUUID();
    const replaced = await this.database.withCompany(companyId, async (tx) => {
      const contractor = await this.require(tx, contractorId);
      if (!contractor.requirements.includes(kind)) throw new BadRequestException();
      const old = await tx
        .delete(contractorDocuments)
        .where(
          and(
            eq(contractorDocuments.contractorId, contractorId),
            eq(contractorDocuments.kind, kind),
            eq(contractorDocuments.status, 'pending'),
          ),
        )
        .returning({ id: contractorDocuments.id });
      await tx
        .insert(contractorDocuments)
        .values({ id, contractorId, kind, expiresOn, fileType: type });
      await this.files.save(documentKey(companyId, id), body, type);
      return old;
    });
    if (replaced.length > 0) {
      await this.files.remove(replaced.map((document) => documentKey(companyId, document.id)));
    }
    return id;
  }

  async document(companyId: string, id: string): Promise<CleanDocument> {
    const [found] = await this.database.withCompany(companyId, (tx) =>
      tx
        .select({ type: contractorDocuments.fileType })
        .from(contractorDocuments)
        .where(eq(contractorDocuments.id, id)),
    );
    if (!found) throw new NotFoundException();
    return { type: found.type, body: await this.files.read(documentKey(companyId, id)) };
  }

  /** Again on an approved one, it corrects the date or finds more people on the payroll. */
  async approve(manager: Manager, id: string, { expiresOn, personIds }: Approval): Promise<void> {
    if (expiresOn < today()) throw new BadRequestException();
    await this.database
      .withCompany(manager.companyId, async (tx) => {
        const [document] = await tx
          .update(contractorDocuments)
          .set({ status: 'approved', expiresOn, reviewedBy: manager.name, reason: null })
          .where(and(eq(contractorDocuments.id, id), ne(contractorDocuments.status, 'returned')))
          .returning();
        if (!document) throw new NotFoundException();
        if (document.kind === 'payroll' && personIds.length > 0) {
          await tx
            .insert(payrollPeople)
            .values([...new Set(personIds)].map((personId) => ({ documentId: id, personId })))
            .onConflictDoNothing();
        }
      })
      .catch(explain('NAME_TAKEN'));
  }

  /** Also for one approved by mistake: it stops counting, and stays with its reason. */
  async returnDocument(manager: Manager, id: string, reason: string): Promise<void> {
    const saved = await this.database.withCompany(manager.companyId, (tx) =>
      tx
        .update(contractorDocuments)
        .set({ status: 'returned', reason, reviewedBy: manager.name })
        .where(eq(contractorDocuments.id, id))
        .returning({ id: contractorDocuments.id }),
    );
    if (saved.length === 0) throw new NotFoundException();
  }

  async addWorker({ companyId, contractorId }: LinkHolder, input: WorkerInput): Promise<string> {
    const [saved] = await this.database
      .withCompany(companyId, async (tx) => {
        await this.require(tx, contractorId);
        const waiting = await tx.$count(contractorWorkers, waitingWorker(contractorId));
        if (waiting >= MAX_WAITING_WORKERS) throw new BadRequestException();
        return tx
          .insert(contractorWorkers)
          .values({ contractorId, ...input })
          .returning({ id: contractorWorkers.id });
      })
      .catch(explain('ID_NUMBER_TAKEN'));
    if (!saved) throw new Error('The person was not saved');
    return saved.id;
  }

  /** The first time it creates the person, or recognizes someone. Later it changes the dates. */
  async authorize(manager: Manager, id: string, input: PermitInput): Promise<void> {
    const { startsOn, endsOn, areas, positionId, idNumber } = input;
    await this.database
      .withCompany(manager.companyId, async (tx) => {
        const [worker] = await tx
          .select()
          .from(contractorWorkers)
          .where(and(eq(contractorWorkers.id, id), isNull(contractorWorkers.removedAt)))
          .for('update');
        if (!worker) throw new NotFoundException();
        const permit = { startsOn, endsOn, areas, authorizedBy: manager.name };
        const own = eq(contractorWorkers.id, id);
        if (worker.personId) {
          const moved = await this.people.moveContractor(tx, worker.personId, positionId);
          if (!moved) throw new BadRequestException();
          await tx.update(contractorWorkers).set(permit).where(own);
          return;
        }
        if (!idNumber) throw new BadRequestException();
        const { name, contractorId } = worker;
        const placed = { idNumber, name, positionId };
        const { id: personId, cameBack } = await this.people.placeContractor(tx, placed);
        // One permit for each person in a company: the new one replaces the previous one. For
        // someone who had left the plant, no permit from before counts again.
        await tx
          .update(contractorWorkers)
          .set({ removedAt: new Date() })
          .where(
            and(
              cameBack ? undefined : eq(contractorWorkers.contractorId, contractorId),
              eq(contractorWorkers.personId, personId),
              isNull(contractorWorkers.removedAt),
            ),
          );
        await tx
          .update(contractorWorkers)
          .set({ ...permit, personId, idNumber })
          .where(own);
      })
      .catch(explain('ID_NUMBER_TAKEN'));
  }

  /** Someone who never entered disappears. Someone who did keeps the record. */
  async removeWorker(companyId: string, id: string): Promise<void> {
    await this.database.withCompany(companyId, async (tx) => {
      const deleted = await tx
        .delete(contractorWorkers)
        .where(and(eq(contractorWorkers.id, id), isNull(contractorWorkers.personId)))
        .returning({ id: contractorWorkers.id });
      if (deleted.length > 0) return;
      const removed = await tx
        .update(contractorWorkers)
        .set({ removedAt: new Date() })
        .where(and(eq(contractorWorkers.id, id), isNull(contractorWorkers.removedAt)))
        .returning({ id: contractorWorkers.id });
      if (removed.length === 0) throw new NotFoundException();
    });
  }

  /** The contractor can take back a name only while nobody authorized it. */
  async withdrawWorker({ companyId, contractorId }: LinkHolder, id: string): Promise<void> {
    const deleted = await this.database.withCompany(companyId, (tx) =>
      tx
        .delete(contractorWorkers)
        .where(and(eq(contractorWorkers.id, id), waitingWorker(contractorId)))
        .returning({ id: contractorWorkers.id }),
    );
    if (deleted.length === 0) throw new NotFoundException();
  }

  private async require(tx: Transaction, id: string) {
    const [contractor] = await tx.select().from(contractors).where(eq(contractors.id, id));
    if (!contractor) throw new NotFoundException();
    return contractor;
  }

  /** Contractors with their papers and people, and what stops each one today. */
  private async read(tx: Transaction, id?: string) {
    const day = today();
    const found = await tx
      .select({
        id: contractors.id,
        name: contractors.name,
        legalId: contractors.legalId,
        contactName: contractors.contactName,
        contactEmail: contractors.contactEmail,
        contactPhone: contractors.contactPhone,
        requirements: contractors.requirements,
      })
      .from(contractors)
      .where(id ? eq(contractors.id, id) : undefined)
      .orderBy(contractors.name);
    const documents = await tx
      .select({
        id: contractorDocuments.id,
        contractorId: contractorDocuments.contractorId,
        kind: contractorDocuments.kind,
        expiresOn: contractorDocuments.expiresOn,
        status: contractorDocuments.status,
        reason: contractorDocuments.reason,
        reviewedBy: contractorDocuments.reviewedBy,
        createdAt: contractorDocuments.createdAt,
      })
      .from(contractorDocuments)
      .where(id ? eq(contractorDocuments.contractorId, id) : undefined)
      .orderBy(desc(contractorDocuments.createdAt));
    const workers = await tx
      .select()
      .from(contractorWorkers)
      .where(
        and(
          isNull(contractorWorkers.removedAt),
          id ? eq(contractorWorkers.contractorId, id) : undefined,
        ),
      )
      .orderBy(contractorWorkers.name);
    const names = await this.people.activeContractors(tx);
    const listed = Map.groupBy(await tx.select().from(payrollPeople), (row) => row.documentId);

    return found.map((contractor) => {
      const own = documents.filter((document) => document.contractorId === contractor.id);
      const states = requirementStates(contractor.requirements, own, day);
      const payroll = currentDocument(own, 'payroll');
      const onPayroll = new Set(listed.get(payroll?.id ?? '')?.map((row) => row.personId));
      return {
        contractor,
        states,
        onPayroll,
        documents: own,
        workers: workers
          .filter((worker) => worker.contractorId === contractor.id)
          // Someone who stopped coming to the plant.
          .filter((worker) => !worker.personId || names.has(worker.personId))
          .map(({ id: workerId, idNumber, name, job, personId, startsOn, endsOn, areas }) => ({
            id: workerId,
            idNumber,
            name: names.get(personId ?? '') ?? name,
            job,
            personId,
            startsOn,
            endsOn,
            areas,
            problems:
              personId && startsOn && endsOn
                ? permitProblems(
                    { startsOn, endsOn, papers: states, onPayroll: onPayroll.has(personId) },
                    day,
                  )
                : [],
          })),
      };
    });
  }
}

const waitingWorker = (contractorId: string) =>
  and(
    eq(contractorWorkers.contractorId, contractorId),
    isNull(contractorWorkers.personId),
    isNull(contractorWorkers.removedAt),
  );
