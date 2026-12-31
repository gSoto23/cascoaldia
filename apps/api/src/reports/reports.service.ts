import { ConflictException, ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { decide, TIME_ZONE } from '@radarepp/rules';
import {
  type Attempt,
  type Conflict,
  type Entries,
  MAX_REPORT_ROWS,
  type Range,
  type ReportKind,
  type ReportPeople,
  reasonText,
  requirementName,
  writtenIdNumber,
  writtenSizes,
} from '@radarepp/schema';
import { AccessService, type Manager } from '../access/access.service.js';
import { BrandService } from '../brand/brand.service.js';
import { ContractorsService } from '../contractors/contractors.service.js';
import { Database, type Transaction } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { EquipmentService, type PersonDelivery } from '../equipment/equipment.service.js';
import { GateService } from '../gate/gate.service.js';
import { InductionService } from '../induction/induction.service.js';
import { PeopleService } from '../people/people.service.js';
import { dayOf, today } from '../today.js';
import type { Poster } from './poster.js';
import { type Cell, type Report, type Section, written } from './report.js';

/** More than this takes too long to draw, and nobody reads it. */
/** Signatures read at the same time. */
const AT_ONCE = 8;
/** Enough to find someone. With more, it is faster to write another letter. */
const FIRST = 8;

type Entry = Entries['entries'][number];

export const hour = (moment: string) =>
  new Intl.DateTimeFormat('es-CR', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(new Date(moment));

const day = (value: string | null | undefined): Cell => (value ? { day: value } : '');

const noted = (correction: Attempt['correction']) =>
  correction ? `No cuenta: ${correction.reason} (${correction.correctedBy})` : '';

/** Owns no tables: it asks each module for its part, and puts them together. */
@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
    @Inject(InductionService) private readonly induction: InductionService,
    @Inject(ContractorsService) private readonly contractors: ContractorsService,
    @Inject(GateService) private readonly gate: GateService,
    @Inject(BrandService) private readonly brand: BrandService,
  ) {}

  findPeople(companyId: string, search: string): Promise<ReportPeople> {
    return this.people.withHistory(companyId, search, FIRST);
  }

  async poster(companyId: string): Promise<Poster> {
    const { company, brand } = await this.database.withCompany(companyId, async (tx) => ({
      company: await this.access.company(tx),
      brand: await this.brand.printed(tx),
    }));
    if (!company) throw new ForbiddenException();
    const address = `${await this.access.addressOf(companyId)}/perfil`;
    return { company: company.name, brand, address };
  }

  async person(manager: Manager, id: string): Promise<Report> {
    const { companyId } = manager;
    const { permits } = await this.contractors.permits(companyId);
    const { equipment: catalog } = await this.equipment.catalog(companyId);
    const names = new Map(catalog.map((item) => [item.id, item.name]));
    const found = await this.database.withCompany(companyId, async (tx) => ({
      heading: await this.heading(tx, manager),
      person: await this.people.record(tx, id),
      deliveries: await this.equipment.history(tx, id),
      exams: await this.induction.history(tx, id),
      companies: await this.contractors.permitsOf(tx, id),
      entries: few(await this.gate.scansOf(tx, [id], MAX_REPORT_ROWS + 1)),
    }));
    const { heading, person, deliveries, exams, companies, entries } = found;
    const contractor = person.kind === 'contractor';
    const equipment = person.equipment.map((item) => ({
      name: names.get(item.id) ?? '',
      expiresOn: item.expiresOn,
    }));
    const { passes, reasons } = decide(
      {
        inductionExpiresOn: person.inductionExpiresOn,
        courses: person.courses.filter((course) => course.required),
        equipment,
        permits: contractor ? permits.filter((permit) => permit.personId === id) : null,
      },
      today(),
    );

    const sizes = writtenSizes(person.sizes);
    return {
      ...heading,
      title: 'Historial',
      about: person.name,
      facts: [
        ['Nombre', person.name],
        ['Tipo', contractor ? 'Contratista' : 'Empleado de planta'],
        ['Puesto', person.position.name],
        ...(person.idNumber
          ? ([['Cédula', writtenIdNumber(person.idNumber)]] as [string, string][])
          : []),
        ...(sizes ? ([['Tallas', sizes]] as [string, string][]) : []),
        [
          'Hoy',
          !person.active
            ? 'Ya no viene a la planta'
            : passes
              ? 'Pasa'
              : `No pasa. ${reasons.map(reasonText).join(' ')}`,
        ],
      ],
      sections: [
        {
          title: 'Equipo de su puesto',
          columns: [
            { title: 'Equipo', width: 0.5 },
            { title: 'Vale hasta', width: 0.5 },
          ],
          rows: equipment.map(({ name, expiresOn }) => [
            name,
            expiresOn ? { day: expiresOn } : contractor ? 'Sin revisar' : 'Sin entregar',
          ]),
        },
        ...(person.courses.length > 0
          ? [
              {
                title: 'Cursos asignados',
                columns: [
                  { title: 'Curso', width: 0.5 },
                  { title: 'Para entrar', width: 0.2 },
                  { title: 'Vale hasta', width: 0.3 },
                ],
                rows: person.courses.map(({ name, required, expiresOn }) => [
                  name,
                  required ? 'Obligatorio' : 'No se pide',
                  expiresOn ? { day: expiresOn } : 'Sin hacer',
                ]),
              },
            ]
          : []),
        ...(contractor
          ? [
              {
                title: 'Autorizaciones',
                columns: [
                  { title: 'Contratista', width: 0.24 },
                  { title: 'Trabajo', width: 0.16 },
                  { title: 'Desde', width: 0.12 },
                  { title: 'Hasta', width: 0.12 },
                  { title: 'Áreas', width: 0.12 },
                  { title: 'Autorizó', width: 0.12 },
                  { title: 'Salió', width: 0.12 },
                ],
                rows: companies.map(({ company, permit }) => [
                  company,
                  permit.job,
                  day(permit.startsOn),
                  day(permit.endsOn),
                  permit.areas,
                  permit.authorizedBy ?? '',
                  day(permit.removedAt && dayOf(permit.removedAt)),
                ]),
              },
            ]
          : []),
        examSection(exams.map((exam) => [exam])),
        await this.deliverySection(
          companyId,
          contractor ? 'Equipo revisado' : 'Entregas',
          deliveries,
        ),
        entrySection('Ingresos', entries, false),
      ],
    };
  }

  async contractor(manager: Manager, id: string): Promise<Report> {
    const found = await this.database.withCompany(manager.companyId, async (tx) => {
      const history = await this.contractors.history(tx, id);
      const ids = history.workers.flatMap(({ personId }) => personId ?? []);
      return {
        ...history,
        heading: await this.heading(tx, manager),
        names: await this.people.names(tx, ids),
        scans: few(await this.gate.scansOf(tx, ids, MAX_REPORT_ROWS + 1)),
      };
    });
    const { contractor, documents, workers, heading, names, scans } = found;
    // Someone may also come with another company, so only while on this one's list.
    const entries = scans.filter(({ person, scannedAt }) =>
      workers.some(
        (worker) =>
          worker.personId === person?.id &&
          new Date(scannedAt) >= worker.createdAt &&
          (!worker.removedAt || new Date(scannedAt) <= worker.removedAt),
      ),
    );
    const status = { pending: 'Por revisar', approved: 'Aprobado', returned: 'Devuelto' };

    return {
      ...heading,
      title: 'Historial de contratista',
      about: contractor.name,
      facts: [
        ['Contratista', contractor.name],
        ...(contractor.legalId
          ? ([['Cédula jurídica', contractor.legalId]] as [string, string][])
          : []),
        [
          'Contacto',
          [contractor.contactName, contractor.contactEmail, contractor.contactPhone]
            .filter(Boolean)
            .join(', '),
        ],
        [
          'Se le pide',
          contractor.requirements.map((kind) => requirementName[kind]).join(', ') ||
            'Ningún documento',
        ],
      ],
      sections: [
        {
          title: 'Documentos',
          columns: [
            { title: 'Documento', width: 0.27 },
            { title: 'Llegó', width: 0.13 },
            { title: 'Vale hasta', width: 0.13 },
            { title: 'Estado', width: 0.12 },
            { title: 'Revisó', width: 0.15 },
            { title: 'Motivo', width: 0.2 },
          ],
          rows: documents.map((document) => [
            requirementName[document.kind],
            { day: dayOf(document.createdAt) },
            { day: document.expiresOn },
            status[document.status],
            document.reviewedBy ?? '',
            document.reason ?? '',
          ]),
        },
        {
          title: 'Personas',
          columns: [
            { title: 'Nombre', width: 0.24 },
            { title: 'Trabajo', width: 0.16 },
            { title: 'Desde', width: 0.12 },
            { title: 'Hasta', width: 0.12 },
            { title: 'Áreas', width: 0.12 },
            { title: 'Autorizó', width: 0.12 },
            { title: 'Salió', width: 0.12 },
          ],
          rows: workers.map((worker) => [
            names.get(worker.personId ?? '') ?? worker.name,
            worker.job,
            day(worker.startsOn),
            day(worker.endsOn),
            worker.areas,
            worker.authorizedBy ?? '',
            day(worker.removedAt && dayOf(worker.removedAt)),
          ]),
        },
        entrySection('Ingresos de su gente', entries, true),
      ],
    };
  }

  /** One thing between two days, for everyone. */
  async between(manager: Manager, kind: ReportKind, range: Range): Promise<Report> {
    const { companyId } = manager;
    const limit = MAX_REPORT_ROWS + 1;
    const [heading, section] = await this.database.withCompany(companyId, async (tx) => {
      const named = async <T extends { personId: string }>(rows: T[]) => {
        const names = await this.people.names(tx, [...new Set(rows.map((row) => row.personId))]);
        return rows.map((row) => [row, names.get(row.personId) ?? ''] as [T, string]);
      };
      const read = async () => {
        switch (kind) {
          case 'entries':
            return entrySection(
              'Ingresos',
              few(await this.gate.scannedBetween(tx, range, limit)),
              true,
            );
          case 'inductions':
            return examSection(
              await named(few(await this.induction.takenBetween(tx, range, limit))),
            );
          case 'deliveries':
            return named(few(await this.equipment.signedBetween(tx, range, limit)));
        }
      };
      return [await this.heading(tx, manager), await read()] as const;
    });
    const titles = {
      entries: 'Ingresos',
      deliveries: 'Entregas firmadas',
      inductions: 'Inducciones y cursos',
    };
    const ready = Array.isArray(section)
      ? await this.deliverySection(
          companyId,
          titles.deliveries,
          section.map(([delivery]) => delivery),
          section.map(([, name]) => name),
        )
      : section;
    return {
      ...heading,
      title: titles[kind],
      about: `${range.from} a ${range.to}`,
      facts: [
        ['Desde', written(range.from)],
        ['Hasta', written(range.to)],
        ['Cantidad', String(ready.rows.length)],
      ],
      sections: [ready],
    };
  }

  async heading(tx: Transaction, { name }: Pick<Manager, 'name'>) {
    const company = await this.access.company(tx);
    if (!company) throw new ForbiddenException();
    const now = new Date();
    return {
      company: company.name,
      brand: await this.brand.printed(tx),
      made: `Hecho el ${written(dayOf(now))} a las ${hour(now.toISOString())} por ${name}`,
    };
  }

  /** Outside of any transaction, because each signature is a file. */
  private async deliverySection(
    companyId: string,
    title: string,
    deliveries: PersonDelivery[],
    names?: string[],
  ): Promise<Section> {
    const signatures: Cell[] = [];
    for (let start = 0; start < deliveries.length; start += AT_ONCE) {
      const group = deliveries.slice(start, start + AT_ONCE);
      signatures.push(
        ...(await Promise.all(group.map((delivery) => this.signature(companyId, delivery)))),
      );
    }
    return {
      title,
      columns: [
        { title: 'Fecha', width: 0.12 },
        ...(names ? [{ title: 'Persona', width: 0.2 }] : []),
        { title: 'Equipo y hasta cuándo vale', width: 0.3 },
        { title: 'Responsable', width: 0.16 },
        { title: 'Firma', width: 0.18 },
        { title: 'Nota', width: 0.2 },
      ],
      rows: deliveries.map((delivery, i) => [
        { day: delivery.deliveredOn },
        ...(names ? [names[i] ?? ''] : []),
        delivery.items.map((item) => `${item.name}: ${written(item.expiresOn)}`).join('\n'),
        delivery.deliveredBy,
        signatures[i] ?? '',
        noted(delivery.correction),
      ]),
    };
  }

  async signature(
    companyId: string,
    { id, kind }: Pick<PersonDelivery, 'id' | 'kind'>,
  ): Promise<Cell> {
    if (kind === 'checked') return 'Revisión, sin firma';
    try {
      return { signature: await this.equipment.signature(companyId, id) };
    } catch (error) {
      // One lost file must not take the rest of the history with it, and it must be said.
      this.logger.error(`The signature of ${id} could not be read`, describeError(error));
      return 'No se pudo leer la firma';
    }
  }
}

function few<T>(rows: T[]): T[] {
  if (rows.length > MAX_REPORT_ROWS) {
    throw new ConflictException({ code: 'TOO_MANY_ROWS' } satisfies Conflict);
  }
  return rows;
}

const examSection = (exams: [Attempt, string?][]): Section => {
  const named = exams.some(([, name]) => name !== undefined);
  return {
    title: 'Inducciones y cursos',
    columns: [
      { title: 'Fecha', width: 0.12 },
      { title: 'Curso', width: 0.18 },
      ...(named ? [{ title: 'Persona', width: 0.18 }] : []),
      { title: 'Resultado', width: 0.12 },
      { title: 'Respuestas', width: 0.11 },
      { title: 'Versión', width: 0.08 },
      { title: 'Vale hasta', width: 0.12 },
      { title: 'Nota', width: 0.14 },
    ],
    rows: exams.map(([exam, name]) => [
      { day: exam.takenOn },
      exam.course?.name ?? 'Inducción',
      ...(named ? [name ?? ''] : []),
      exam.expiresOn ? 'Aprobó' : 'No aprobó',
      `${exam.correct} de ${exam.total}`,
      exam.version,
      day(exam.expiresOn),
      noted(exam.correction),
    ]),
  };
};

const entrySection = (title: string, entries: Entry[], named: boolean): Section => ({
  title,
  columns: [
    { title: 'Fecha', width: 0.13 },
    { title: 'Hora', width: 0.12 },
    ...(named ? [{ title: 'Persona', width: 0.24 }] : []),
    { title: 'Resultado', width: 0.11 },
    { title: 'Motivo', width: 0.3 },
    { title: 'Celular', width: 0.16 },
  ],
  rows: entries.map((entry) => [
    { day: dayOf(new Date(entry.scannedAt)) },
    hour(entry.scannedAt),
    ...(named ? [entry.person?.name ?? 'Carné desconocido'] : []),
    entry.passed ? 'Pasó' : 'No pasó',
    [
      ...entry.reasons.map(reasonText),
      ...(entry.late ? ['Se registró más de un día después.'] : []),
      ...(entry.passed && entry.oldList
        ? ['Lista de más de un día: lo decidió el administrador.']
        : []),
    ].join(' '),
    entry.phone,
  ]),
});
