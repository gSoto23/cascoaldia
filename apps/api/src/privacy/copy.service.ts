import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  accidentAgents,
  accidentForms,
  accidentTraumas,
  bodyParts,
  type DataRequest,
  reasonText,
  requestName,
  writtenIdNumber,
  writtenSizes,
} from '@radarepp/schema';
import type { Manager } from '../access/access.service.js';
import { AccidentsService } from '../accidents/accidents.service.js';
import { ContractorsService } from '../contractors/contractors.service.js';
import { Database, type Transaction } from '../db/database.js';
import { EquipmentService } from '../equipment/equipment.service.js';
import { GateService } from '../gate/gate.service.js';
import { TrainingService } from '../gate/training.service.js';
import { InductionService } from '../induction/induction.service.js';
import { replacementReasons } from '../orders/reasons.js';
import { OrdersService } from '../orders/orders.service.js';
import { PeopleService } from '../people/people.service.js';
import { PinsService, type WorkerPhone } from '../profile/pins.service.js';
import { type Cell, type Report, type Section, written } from '../reports/report.js';
import { hour, ReportsService } from '../reports/reports.service.js';
import { dayOf } from '../today.js';
import { RequestsService } from './requests.service.js';

/** Whole, however long it is: the law does not let the plant leave out a part. */
const ALL = Number.MAX_SAFE_INTEGER;
/** Signatures read at the same time. */
const AT_ONCE = 8;

const day = (value: string | Date | null): Cell =>
  value ? { day: typeof value === 'string' ? value : dayOf(value) } : '';

const states: Record<DataRequest['state'], string> = {
  open: 'Por responder',
  waiting: 'Falta que la persona la complete',
  done: 'Atendida',
  refused: 'No se aceptó',
};

/** What each thing is kept for. The law asks to say it with the copy. */
const purposes: [string, string][] = [
  ['Nombre, cédula, puesto y foto', 'Saber quién es la persona y reconocerla en la entrada.'],
  ['Tallas y equipo', 'Entregar el equipo de protección que le queda y cambiarlo a tiempo.'],
  ['Firma', 'Dejar constancia de lo que recibió.'],
  ['Cursos y respuestas', 'Comprobar que recibió la capacitación.'],
  ['Ingresos', 'Controlar quién entra y saber quién estuvo en la planta.'],
  ['Fotos de la estación', 'Enseñarle a la estación a reconocer mejor el equipo.'],
  ['Accidentes', 'Avisar al seguro, investigar por qué pasaron y evitar que se repitan.'],
  ['Contacto de emergencia', 'Llamarlo si a la persona le pasa algo.'],
];

/** Everything kept about one person, without the data of anybody else. */
@Injectable()
export class CopyService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(RequestsService) private readonly requests: RequestsService,
    @Inject(ReportsService) private readonly reports: ReportsService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
    @Inject(InductionService) private readonly induction: InductionService,
    @Inject(ContractorsService) private readonly contractors: ContractorsService,
    @Inject(GateService) private readonly gate: GateService,
    @Inject(OrdersService) private readonly orders: OrdersService,
    @Inject(PinsService) private readonly pins: PinsService,
    @Inject(AccidentsService) private readonly accidents: AccidentsService,
    @Inject(TrainingService) private readonly training: TrainingService,
  ) {}

  async forManager(manager: Manager, requestId: string): Promise<Report> {
    const { request } = await this.requests.one(manager.companyId, requestId);
    if (request.kind !== 'copy' || !request.personId) throw new NotFoundException();
    return this.copy(manager.companyId, request.personId, manager);
  }

  /** Once the plant said yes: until then, the phone of someone else could take it all at once. */
  async forOwner({ companyId, personId }: WorkerPhone, requestId: string): Promise<Report> {
    const { request } = await this.requests.one(companyId, requestId);
    if (request.personId !== personId || request.kind !== 'copy') throw new NotFoundException();
    if (request.state !== 'done') throw new ForbiddenException();
    return this.copy(companyId, personId, { name: request.name });
  }

  async receipt(manager: Manager, id: string): Promise<Report> {
    const { request } = await this.requests.one(manager.companyId, id);
    const heading = await this.database.withCompany(manager.companyId, (tx) =>
      this.reports.heading(tx, manager),
    );
    const { state, question, askedOn, reply, repliedOn, answer, answeredOn, answeredBy } = request;
    const facts: [string, string | null][] = [
      ['Persona', request.name],
      ['Pidió', requestName[request.kind]],
      ['Detalle', request.detail],
      ['Recibida el', written(request.receivedOn)],
      ['Cómo llegó', request.registeredBy ? `La registró ${request.registeredBy}` : 'Su perfil'],
      ['Avisarle en', request.contact || (request.registeredBy ? null : 'Su perfil')],
      ['Se le preguntó', question && `${question} (${written(askedOn ?? '')})`],
      ['Contestó', reply && `${reply} (${written(repliedOn ?? '')})`],
      ['Estado', states[state]],
      [
        'Último día',
        state === 'open' || state === 'waiting'
          ? `${written(request.dueOn)}, para ${state === 'open' ? 'la planta' : 'la persona'}`
          : null,
      ],
      ['Respuesta', answer],
      ['Respondió', answer && `${answeredBy ?? ''} (${written(answeredOn ?? '')})`],
      [
        'Si no está conforme',
        state === 'refused'
          ? 'Puede acudir a la Agencia de Protección de Datos de los Habitantes, PRODHAB.'
          : null,
      ],
    ];
    return {
      ...heading,
      title: 'Solicitud sobre datos personales',
      about: request.name,
      facts: facts.flatMap(([name, value]) => (value ? [[name, value]] : [])),
      sections: [],
    };
  }

  private async copy(companyId: string, id: string, maker: Pick<Manager, 'name'>): Promise<Report> {
    const names = new Map(
      (await this.equipment.catalog(companyId)).equipment.map((item) => [item.id, item.name]),
    );
    const found = await this.database.withCompany(companyId, (tx) => this.read(tx, id, maker));
    const {
      heading,
      person,
      deliveries,
      exams,
      permits,
      payrolls,
      entries,
      kept,
      pictures,
      requests,
      accidents,
    } = found;
    const { asked, ordered } = found.orders;

    const signatures: Cell[] = [];
    for (let start = 0; start < deliveries.length; start += AT_ONCE) {
      const group = deliveries.slice(start, start + AT_ONCE);
      const read = group.map((delivery) => this.reports.signature(companyId, delivery));
      signatures.push(...(await Promise.all(read)));
    }
    const photos: Buffer[] = [];
    if (person.photoId) photos.push(await this.people.photo(companyId, id, 'full'));
    if (person.proposedPhotoId) {
      photos.push(await this.people.proposedPhoto(companyId, id, person.proposedPhotoId));
    }

    const facts: [string, string | null][] = [
      ['Nombre', person.name],
      ['Cédula', person.idNumber && writtenIdNumber(person.idNumber)],
      ['Tipo', person.kind === 'contractor' ? 'Contratista' : 'Empleado de planta'],
      ['Puesto', person.position.name],
      ['Tallas', writtenSizes(person.sizes)],
      ['En la lista desde', written(dayOf(person.createdAt))],
      ['Salió el', person.active || !person.leftOn ? null : written(person.leftOn)],
      // The answer cannot carry the data of others, also when this person wrote it.
      [
        'Contacto de emergencia',
        person.emergency ? 'Hay uno guardado. No se copia porque es de otra persona.' : 'No hay',
      ],
      ['Carné', 'Un código al azar, que no dice nada de la persona'],
      [
        'PIN de su perfil',
        kept.pinCreatedAt
          ? `Creado el ${written(dayOf(kept.pinCreatedAt))}. No se guarda de forma que se pueda leer.`
          : 'No tiene',
      ],
      ['Foto', photos.length > 0 ? 'Aquí abajo' : 'No hay'],
    ];

    const section = (title: string, columns: [string, number][], rows: Cell[][]): Section => ({
      title,
      columns: columns.map(([name, width]) => ({ title: name, width })),
      rows,
    });
    return {
      ...heading,
      title: 'Copia de datos personales',
      about: person.name,
      facts: facts.flatMap(([name, value]) => (value ? [[name, value]] : [])),
      photos,
      sections: [
        section(
          'Para qué se guarda',
          [
            ['Dato', 0.35],
            ['Para qué', 0.65],
          ],
          purposes,
        ),
        section(
          'Equipo de su puesto',
          [
            ['Equipo', 0.5],
            ['Vale hasta', 0.5],
          ],
          person.equipment.map((item) => [names.get(item.id) ?? '', day(item.expiresOn)]),
        ),
        section(
          person.kind === 'contractor' ? 'Equipo revisado' : 'Entregas',
          [
            ['Fecha', 0.14],
            ['Equipo y hasta cuándo vale', 0.36],
            ['Firma', 0.2],
            ['Nota', 0.3],
          ],
          deliveries.map((delivery, i) => [
            day(delivery.deliveredOn),
            delivery.items.map((item) => `${item.name}: ${written(item.expiresOn)}`).join('\n'),
            signatures[i] ?? '',
            noted(delivery.correction),
          ]),
        ),
        section(
          'Cambios de equipo que pidió',
          [
            ['Fecha', 0.2],
            ['Equipo', 0.4],
            ['Motivo', 0.4],
          ],
          asked.map(({ at, name, reason }) => [day(at), name, replacementReasons[reason]]),
        ),
        section(
          'Equipo pedido para la persona',
          [
            ['Fecha', 0.2],
            ['Equipo', 0.8],
          ],
          ordered.map(({ at, name }) => [day(at), name]),
        ),
        section(
          'Cursos asignados',
          [
            ['Curso', 0.6],
            ['Vale hasta', 0.4],
          ],
          person.courses.map(({ name, expiresOn }) => [name, day(expiresOn) || 'Sin hacer']),
        ),
        section(
          'Exámenes',
          [
            ['Fecha', 0.14],
            ['Curso', 0.24],
            ['Resultado', 0.14],
            ['Respuestas', 0.12],
            ['Vale hasta', 0.14],
            ['Nota', 0.22],
          ],
          exams.map((exam) => [
            day(exam.takenOn),
            courseName(exam),
            exam.expiresOn ? 'Aprobó' : 'No aprobó',
            `${exam.correct} de ${exam.total}`,
            day(exam.expiresOn),
            noted(exam.correction),
          ]),
        ),
        section(
          'Lo que respondió en cada examen',
          [
            ['Fecha', 0.14],
            ['Curso', 0.2],
            ['Pregunta', 0.36],
            ['Respondió', 0.3],
          ],
          exams.flatMap((exam) =>
            exam.answers.map(({ question, chosen }) => [
              day(exam.takenOn),
              courseName(exam),
              question,
              chosen,
            ]),
          ),
        ),
        ...(person.kind === 'contractor' || permits.length > 0
          ? [
              section(
                'Autorizaciones como contratista',
                [
                  ['Empresa', 0.28],
                  ['Trabajo', 0.22],
                  ['Desde', 0.13],
                  ['Hasta', 0.13],
                  ['Áreas', 0.11],
                  ['Salió', 0.13],
                ],
                permits.map(({ company, permit }) => [
                  company,
                  permit.job,
                  day(permit.startsOn),
                  day(permit.endsOn),
                  permit.areas,
                  day(permit.removedAt),
                ]),
              ),
              section(
                'Planillas donde aparece',
                [
                  ['Empresa', 0.6],
                  ['Llegó', 0.4],
                ],
                payrolls.map(({ company, receivedAt }) => [company, day(receivedAt)]),
              ),
            ]
          : []),
        section(
          'Ingresos',
          [
            ['Fecha', 0.16],
            ['Hora', 0.14],
            ['Resultado', 0.14],
            ['Motivo', 0.56],
          ],
          entries.map((entry) => [
            day(new Date(entry.scannedAt)),
            hour(entry.scannedAt),
            entry.passed ? 'Pasó' : 'No pasó',
            // Who let them through is someone else.
            entry.reasons
              .map(({ code, name }) =>
                reasonText(code === 'let_through' ? { code } : { code, name }),
              )
              .join(' '),
          ]),
        ),
        section(
          'Fotos de la estación',
          [['Tomada el', 1]],
          pictures.map((at) => [day(at)]),
        ),
        section(
          'Celulares que recuerdan su perfil',
          [
            ['Desde', 0.5],
            ['Hasta', 0.5],
          ],
          kept.phones.map((phone) => [day(phone.createdAt), day(phone.expiresAt)]),
        ),
        section(
          'Lo que aceptó',
          [
            ['Texto', 0.4],
            ['Versión', 0.2],
            ['Aceptado el', 0.2],
            ['Retirado el', 0.2],
          ],
          [
            ...kept.terms.map(({ version, acceptedAt }) => [
              'Términos y condiciones',
              version,
              day(acceptedAt),
              '',
            ]),
            ...kept.faces.map(({ version, acceptedAt, withdrawnAt }) => [
              'Comparar su cara en la entrada',
              version,
              day(acceptedAt),
              day(withdrawnAt),
            ]),
          ],
        ),
        section(
          'Solicitudes sobre sus datos',
          [
            ['Recibida', 0.14],
            ['Pidió', 0.4],
            ['Respuesta', 0.46],
          ],
          requests.map((request) => [
            day(request.receivedOn),
            [requestName[request.kind], request.detail, request.reply].filter(Boolean).join('\n'),
            [states[request.state], request.question, request.answer].filter(Boolean).join('\n'),
          ]),
        ),
        section(
          'Accidentes',
          [
            ['Fecha', 0.14],
            ['Qué pasó', 0.36],
            ['Lesión', 0.3],
            ['Dejó de trabajar', 0.1],
            ['Volvió', 0.1],
          ],
          // Who saw it is someone else.
          accidents.map((one) => [
            day(one.occurredOn),
            [one.where, one.activity, one.story].join('\n'),
            [
              one.form && accidentForms[one.form],
              one.agent && accidentAgents[one.agent],
              one.trauma && accidentTraumas[one.trauma],
              (one.bodyParts ?? []).map((part) => bodyParts[part]).join(', '),
              one.injuryDetail,
              one.firstAid,
            ]
              .filter(Boolean)
              .join('\n'),
            day(one.stoppedOn),
            day(one.returnedOn),
          ]),
        ),
      ],
    };
  }

  private async read(tx: Transaction, id: string, maker: Pick<Manager, 'name'>) {
    return {
      heading: await this.reports.heading(tx, maker),
      person: await this.people.record(tx, id),
      deliveries: await this.equipment.history(tx, id),
      exams: await this.induction.answered(tx, id),
      permits: await this.contractors.permitsOf(tx, id),
      payrolls: await this.contractors.payrollsOf(tx, id),
      entries: await this.gate.scansOf(tx, [id], ALL),
      orders: await this.orders.askedBy(tx, id),
      kept: await this.pins.kept(tx, id),
      pictures: await this.training.datesOf(tx, id),
      requests: await this.requests.of(tx, id),
      accidents: await this.accidents.of(tx, id),
    };
  }
}

const courseName = ({ course }: { course: { name: string } | null }) => course?.name ?? 'Inducción';

/** Without who corrected it. */
const noted = (correction: { reason: string } | null) =>
  correction ? `No cuenta: ${correction.reason}` : '';
