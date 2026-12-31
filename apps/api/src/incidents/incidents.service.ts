import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type Conflict,
  type Incident,
  type IncidentDetail,
  type IncidentEnd,
  type IncidentInput,
  type IncidentNotice,
  type Incidents,
  type IncidentTold,
  TELL_DAYS,
  writtenIdNumber,
} from '@radarepp/schema';
import { and, desc, eq, getTableColumns, isNotNull, isNull, type SQL, sql } from 'drizzle-orm';
import { AccessService, type Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { MailService } from '../mail.service.js';
import { PeopleService } from '../people/people.service.js';
import { PinsService, type WorkerPhone } from '../profile/pins.service.js';
import { type Report, written } from '../reports/report.js';
import { ReportsService } from '../reports/reports.service.js';
import { addWorkingDays, today } from '../today.js';
import { incidentPeople, incidents } from './schema.js';

/** Rows written at once: PostgreSQL has a limit of values. */
const AT_ONCE = 5000;

const isOpen = isNull(incidents.outcome);
/** Once someone was told, what they were told stays as it was. */
const isUntouched = and(isOpen, isNull(incidents.peopleToldOn), isNull(incidents.agencyToldOn));

const row = {
  ...getTableColumns(incidents),
  affected: sql<number>`(select count(*)::int from ${incidentPeople}
    where ${incidentPeople.incidentId} = ${incidents.id})`,
};
type Row = typeof incidents.$inferSelect & { affected: number };

/** What happened to the data of an account, who has to know, and until when there is to tell. */
@Injectable()
export class IncidentsService {
  private readonly logger = new Logger(IncidentsService.name);

  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(PinsService) private readonly pins: PinsService,
    @Inject(ReportsService) private readonly reports: ReportsService,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  async list(companyId: string): Promise<Incidents> {
    const found = await this.database.withCompany(companyId, (tx) =>
      tx
        .select(row)
        .from(incidents)
        .orderBy(desc(isOpen), desc(incidents.occurredOn), desc(incidents.createdAt)),
    );
    return { today: today(), incidents: found.map(describe) };
  }

  one(companyId: string, id: string): Promise<IncidentDetail> {
    return this.database.withCompany(companyId, async (tx) => {
      const incident = await this.require(tx, id);
      const names = incident.everyone ? [] : await this.affected(tx, id);
      return {
        today: today(),
        incident,
        people: names.map(({ id: person, name }) => ({ id: person, name })),
      };
    });
  }

  /** Written the first time, and corrected until someone is told. */
  async save({ companyId, name }: Manager, id: string, input: IncidentInput): Promise<void> {
    const { people, ...values } = input;
    if (input.knownOn > today()) throw new BadRequestException();
    const isNew = await this.database.withCompany(companyId, async (tx) => {
      const affected = input.everyone
        ? await this.people.allNames(tx)
        : await this.people.names(tx, people);
      if (!input.everyone && affected.size !== new Set(people).size) {
        throw new BadRequestException();
      }
      const added = await tx
        .insert(incidents)
        .values({ id, ...values, registeredBy: name })
        .onConflictDoNothing()
        .returning({ id: incidents.id });
      if (added.length === 0) {
        await this.change(tx, id, isUntouched, values);
        await tx.delete(incidentPeople).where(eq(incidentPeople.incidentId, id));
      }
      const rows = [...affected.keys()].map((personId) => ({ incidentId: id, personId }));
      for (let start = 0; start < rows.length; start += AT_ONCE) {
        await tx.insert(incidentPeople).values(rows.slice(start, start + AT_ONCE));
      }
      return added.length > 0;
    });
    if (isNew) this.tell(companyId, addWorkingDays(input.occurredOn, TELL_DAYS));
  }

  async told(manager: Manager, id: string, { who, on, how }: IncidentTold): Promise<void> {
    if (on > today()) throw new BadRequestException();
    await this.database.withCompany(manager.companyId, async (tx) => {
      const { occurredOn } = await this.require(tx, id);
      if (on < occurredOn) throw new BadRequestException();
      const by = manager.name;
      await (who === 'people'
        ? this.change(tx, id, and(isOpen, isNull(incidents.peopleToldOn)), {
            peopleToldOn: on,
            peopleToldBy: by,
            peopleToldHow: how,
          })
        : this.change(tx, id, and(isOpen, isNull(incidents.agencyToldOn)), {
            agencyToldOn: on,
            agencyToldBy: by,
            agencyToldHow: how,
          }));
    });
  }

  /** It is closed when both know, and dismissed only while nobody was told. */
  async end(manager: Manager, id: string, { outcome, review }: IncidentEnd): Promise<void> {
    const when =
      outcome === 'dismissed'
        ? isUntouched
        : and(isOpen, isNotNull(incidents.peopleToldOn), isNotNull(incidents.agencyToldOn));
    await this.database.withCompany(manager.companyId, (tx) =>
      this.change(tx, id, when, { outcome, review, endedBy: manager.name, endedOn: today() }),
    );
  }

  /** What one person was told. Also for the copy of their data, inside its transaction. */
  async toldTo(tx: Transaction, personId: string): Promise<IncidentNotice[]> {
    const found = await tx
      .select({
        id: incidents.id,
        occurredOn: incidents.occurredOn,
        nature: incidents.nature,
        data: incidents.data,
        actions: incidents.actions,
        contact: incidents.contact,
        toldOn: incidents.peopleToldOn,
      })
      .from(incidentPeople)
      .innerJoin(incidents, eq(incidents.id, incidentPeople.incidentId))
      .where(and(eq(incidentPeople.personId, personId), isNotNull(incidents.peopleToldOn)))
      .orderBy(desc(incidents.peopleToldOn));
    return found.flatMap(({ toldOn, ...one }) => (toldOn ? [{ ...one, toldOn }] : []));
  }

  async own({ companyId, personId }: WorkerPhone): Promise<{ notices: IncidentNotice[] }> {
    return {
      notices: await this.database.withCompany(companyId, (tx) => this.toldTo(tx, personId)),
    };
  }

  /** What the law asks to tell, on paper. It names nobody: it is the same for everyone. */
  async notice(manager: Manager, id: string): Promise<Report> {
    return this.database.withCompany(manager.companyId, async (tx) => {
      const incident = await this.require(tx, id);
      const heading = await this.reports.heading(tx, manager);
      return {
        ...heading,
        title: 'Aviso de incidente con datos personales',
        about: incident.occurredOn,
        facts: [
          ['Responde por los datos', heading.company],
          ['Cuándo ocurrió', written(incident.occurredOn)],
          ['Cuándo se supo', written(incident.knownOn)],
          ['Qué pasó', incident.nature],
          ['Datos comprometidos', incident.data],
          ['Qué se hizo de inmediato', incident.actions],
          ['Dónde pedir más información', incident.contact],
        ],
        sections: [],
      };
    });
  }

  /** Who has to be told, and who will see it alone in the profile. Only for the managers. */
  async listed(manager: Manager, id: string): Promise<Report> {
    return this.database.withCompany(manager.companyId, async (tx) => {
      const incident = await this.require(tx, id);
      const found = await this.affected(tx, id);
      const withPin = await this.pins.owners(tx);
      return {
        ...(await this.reports.heading(tx, manager)),
        title: 'Personas afectadas',
        about: incident.occurredOn,
        facts: [
          ['Cuándo ocurrió', written(incident.occurredOn)],
          ['Qué pasó', incident.nature],
          ['Fuera de la lista', incident.others || 'Nadie'],
        ],
        sections: [
          {
            title: 'Personas',
            columns: [
              { title: 'Nombre', width: 0.4 },
              { title: 'Cédula', width: 0.2 },
              { title: 'Viene a la planta', width: 0.2 },
              { title: 'Entra a su perfil', width: 0.2 },
            ],
            rows: found.map((person) => [
              person.name,
              person.idNumber ? writtenIdNumber(person.idNumber) : '',
              person.active ? 'Sí' : 'No',
              person.active && withPin.has(person.id) ? 'Sí' : 'No',
            ]),
          },
        ],
      };
    });
  }

  private async affected(tx: Transaction, id: string) {
    const found = await tx
      .select({ id: incidentPeople.personId })
      .from(incidentPeople)
      .where(eq(incidentPeople.incidentId, id));
    const wanted = new Set(found.map((one) => one.id));
    return (await this.people.everyone(tx)).filter((person) => wanted.has(person.id));
  }

  /** Only while it is as whoever changes it saw it. */
  private async change(
    tx: Transaction,
    id: string,
    when: SQL | undefined,
    change: Partial<typeof incidents.$inferInsert>,
  ): Promise<void> {
    const saved = await tx
      .update(incidents)
      .set(change)
      .where(and(eq(incidents.id, id), when))
      .returning({ id: incidents.id });
    if (saved.length > 0) return;
    await this.require(tx, id);
    throw new ConflictException({ code: 'INCIDENT_CHANGED' } satisfies Conflict);
  }

  private async require(tx: Transaction, id: string): Promise<Incident> {
    const [found] = await tx.select(row).from(incidents).where(eq(incidents.id, id));
    if (!found) throw new NotFoundException();
    return describe(found);
  }

  /** All the managers have to know: the days are running. */
  private tell(companyId: string, dueOn: string): void {
    const send = async () => {
      const address = await this.access.addressOf(companyId);
      for (const to of await this.access.managerEmails(companyId)) {
        await this.mail.send({
          to,
          subject: 'Se registró un incidente con los datos de tu cuenta',
          // What happened stays inside: a mail can be read by others.
          text: `En tu cuenta se registró un incidente con datos personales.

Hay que avisar a las personas afectadas y a la PRODHAB a más tardar el ${dueOn.split('-').reverse().join('/')}.

Qué pasó y qué falta: ${address}/ajustes/incidentes

RadarEPP
`,
        });
      }
    };
    send().catch((error: unknown) => {
      this.logger.error('The notice of an incident was not sent', describeError(error));
    });
  }
}

const done = (on: string | null, by: string | null, how: string | null) =>
  on ? { on, by: by ?? '', how: how ?? '' } : null;

function describe(one: Row): Incident {
  return {
    id: one.id,
    occurredOn: one.occurredOn,
    knownOn: one.knownOn,
    dueOn: addWorkingDays(one.occurredOn, TELL_DAYS),
    nature: one.nature,
    data: one.data,
    actions: one.actions,
    contact: one.contact,
    everyone: one.everyone,
    affected: one.affected,
    others: one.others,
    registeredBy: one.registeredBy,
    peopleTold: done(one.peopleToldOn, one.peopleToldBy, one.peopleToldHow),
    agencyTold: done(one.agencyToldOn, one.agencyToldBy, one.agencyToldHow),
    end:
      one.outcome && one.endedOn
        ? { on: one.endedOn, by: one.endedBy ?? '', outcome: one.outcome, review: one.review ?? '' }
        : null,
  };
}
