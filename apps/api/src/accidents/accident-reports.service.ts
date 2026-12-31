import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  accidentAgents,
  accidentForms,
  accidentPlaces,
  type AccidentReport,
  accidentTraumas,
  bodyParts,
  equipmentUse,
  INSURER_DAYS,
  insurerFields,
  type InsurerInput,
  writtenIdNumber,
} from '@radarepp/schema';
import { and, gte, lte } from 'drizzle-orm';
import type { Manager } from '../access/access.service.js';
import { ContractorsService } from '../contractors/contractors.service.js';
import { Database } from '../db/database.js';
import { EquipmentService } from '../equipment/equipment.service.js';
import { PeopleService } from '../people/people.service.js';
import { type Cell, type Report, type Section, written } from '../reports/report.js';
import { ReportsService } from '../reports/reports.service.js';
import { addWorkingDays, today } from '../today.js';
import { AccidentsService, lostDays, type Row } from './accidents.service.js';
import { accidents } from './schema.js';

const day = (value: string | null): Cell => (value ? { day: value } : '');
const dueOn = (row: Row) => addWorkingDays(row.occurredOn, INSURER_DAYS);
const yes = (value: boolean) => (value ? 'Sí' : 'No');

/** An accident on paper, with what each reader needs and nothing else. */
@Injectable()
export class AccidentReportsService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(AccidentsService) private readonly accidents: AccidentsService,
    @Inject(ReportsService) private readonly reports: ReportsService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
    @Inject(ContractorsService) private readonly contractors: ContractorsService,
  ) {}

  /**
   * In the order and with the numbers of the form INS-F-1000648 (09/2025), to copy it into
   * RT-Virtual. `input` is not kept: it goes from the screen to the paper.
   */
  forInsurer(manager: Manager, id: string, input: InsurerInput): Promise<Report> {
    return this.database.withCompany(manager.companyId, async (tx) => {
      const { row, person } = await this.accidents.whole(tx, id);
      if (!person) throw new BadRequestException();
      const settings = await this.accidents.settings(tx);
      const heading = await this.reports.heading(tx, manager);
      const typed = (field: keyof InsurerInput): [string, string, string] => [
        ...insurerFields[field],
        input[field] ?? '',
      ];
      const boxes = (title: string, rows: [string, string, string][]): Section => ({
        title,
        columns: [
          { title: 'Casilla', width: 0.1 },
          { title: 'Dato', width: 0.34 },
          { title: 'Respuesta', width: 0.56 },
        ],
        rows: rows.map(([box, name, value]) => [box, name, value || 'FALTA']),
      });
      return {
        ...heading,
        title: 'Datos para el aviso al INS',
        about: person.name,
        facts: [
          ['Para qué sirve', 'Para llenar el aviso en RT-Virtual. No es el formulario del INS.'],
          ['Último día', written(dueOn(row))],
        ],
        sections: [
          boxes('Persona trabajadora', [
            ['1 a 3', 'Nombre y apellidos', person.name],
            ['4 y 5', 'Identificación', person.idNumber ? writtenIdNumber(person.idNumber) : ''],
            ...(['birthday', 'nationality', 'gender', 'civil', 'schooling', 'email'] as const).map(
              typed,
            ),
            ...(['phone', 'residence', 'iban', 'ccss'] as const).map(typed),
          ]),
          boxes('Relación laboral', [
            ['16', 'Número de póliza', settings.policy],
            ['17', 'Empresa', heading.company],
            ['18', 'Lugar donde trabaja', settings.workplace],
            ['19', 'Correo de la empresa', settings.email],
            ['20', 'Teléfono de la empresa', settings.phone],
            typed('hiredOn'),
            ['22', 'Ocupación', person.position.name],
            ...(['pay', 'days', 'salaries'] as const).map(typed),
          ]),
          boxes('Accidente', [
            ['26', 'Fecha', written(row.occurredOn)],
            ['27', 'Hora', row.occurredAt],
            ['28', 'Dejó de trabajar el', row.stoppedOn ? written(row.stoppedOn) : 'No ha dejado'],
            ['29', 'Horario de ese día', row.shift],
            ['30', 'Condición de la persona', row.fatal ? 'Falleció' : 'Con vida'],
            ...(row.fatal
              ? ([
                  ['31', 'Fecha en que falleció', ''],
                  ['32', 'Dónde falleció', ''],
                ] as [string, string, string][])
              : []),
            ['33', 'Lugar', `${accidentPlaces[row.place]}: ${row.where}`],
            ...(row.route ? ([['33', 'Ruta', row.route]] as [string, string, string][]) : []),
            [
              '34',
              'Testigos',
              row.witnesses
                .map(({ name, contact }) => [name, contact].filter(Boolean).join(', '))
                .join('\n') || 'No hubo',
            ],
            ['35', 'Estaba en teletrabajo', yes(row.place === 'remote')],
            ['36', 'Qué hacía', row.activity],
            ['36', 'Cómo ocurrió', row.story],
            ['37', 'Forma', row.form ? accidentForms[row.form] : ''],
            ['38', 'Agente material', row.agent ? accidentAgents[row.agent] : ''],
            ['39', 'Lesión', row.trauma ? accidentTraumas[row.trauma] : ''],
            ['46', 'Partes del cuerpo', parts(row)],
            ['47', 'Detalle', row.injuryDetail || 'Nada que agregar'],
            ['49', 'Representante de la empresa', settings.representative],
          ]),
        ],
      };
    });
  }

  /** `managers` says what to fix and leaves out what is only of the health of the person. */
  one(manager: Manager, id: string, kind: AccidentReport): Promise<Report> {
    return this.database.withCompany(manager.companyId, async (tx) => {
      const { row, person } = await this.accidents.whole(tx, id);
      const full = kind === 'full';
      const { study } = row;
      const names = new Map(
        full && person ? (await this.equipment.items(tx)).map((item) => [item.id, item.name]) : [],
      );
      const [company] =
        person?.kind === 'contractor' ? await this.contractors.permitsOf(tx, person.id) : [];
      const list: [string, string | null | undefined][] = [
        ['Cuenta', row.voidedBy ? `No cuenta: ${row.voidReason ?? ''} (${row.voidedBy})` : null],
        ['Fecha y hora', `${written(row.occurredOn)}, ${row.occurredAt}`],
        ['Lugar', `${accidentPlaces[row.place]}: ${row.where}`],
        ['Ruta', full ? row.route : null],
        ['Persona', person ? person.name : 'Nadie salió lesionado'],
        ['Cédula', full && person?.idNumber ? writtenIdNumber(person.idNumber) : null],
        ['Puesto', person?.position.name],
        ['Contratista', company?.company],
        ['Horario de ese día', full ? row.shift : null],
        ['Qué hacía', row.activity],
        ['Qué pasó', row.story],
        ['¿Usaba su equipo?', equipmentUse[row.equipment]],
        [
          'Testigos',
          full
            ? row.witnesses
                .map(({ name, contact }) => [name, contact].filter(Boolean).join(', '))
                .join('\n')
            : null,
        ],
        ['Forma', row.form && accidentForms[row.form]],
        ['Lo causó', row.agent && accidentAgents[row.agent]],
        ['Lesión', full && row.trauma ? accidentTraumas[row.trauma] : null],
        ['Partes del cuerpo', full ? parts(row) : null],
        ['Detalle de la lesión', full ? row.injuryDetail : null],
        ['Primeros auxilios', full ? row.firstAid : null],
        ['Falleció', row.fatal ? 'Sí' : null],
        ['Dejó de trabajar el', row.stoppedOn && written(row.stoppedOn)],
        ['Volvió el', row.returnedOn && written(row.returnedOn)],
        ['Días sin trabajar', row.stoppedOn && !row.fatal ? `${lostDays(row, today())}` : null],
        [
          'Aviso al INS',
          person?.kind === 'plant'
            ? row.reportedOn
              ? `${written(row.reportedOn)}${row.caseNumber && `, caso ${row.caseNumber}`}`
              : `Pendiente. Último día: ${written(dueOn(row))}`
            : null,
        ],
        ['Qué se hizo mal', study?.acts],
        ['Qué estaba mal', study?.conditions],
        ['Por qué pudo pasar', study ? study.roots : 'Falta investigarlo'],
      ];
      return {
        ...(await this.reports.heading(tx, manager)),
        title: full ? 'Expediente de accidente' : 'Informe de accidente para jefaturas',
        about: row.occurredOn,
        facts: list.flatMap(([name, value]) => (value ? [[name, value]] : [])),
        sections: [
          {
            title: 'Qué se va a cambiar',
            columns: [
              { title: 'Acción', width: 0.46 },
              { title: 'Responsable', width: 0.24 },
              { title: 'Para el', width: 0.16 },
              { title: 'Hecha', width: 0.14 },
            ],
            rows: (study?.actions ?? []).map((one) => [
              one.what,
              one.who,
              day(one.dueOn),
              yes(one.done),
            ]),
          },
          ...(full && person
            ? [
                {
                  title: 'Equipo de su puesto, hoy',
                  columns: [
                    { title: 'Equipo', width: 0.6 },
                    { title: 'Vale hasta', width: 0.4 },
                  ],
                  rows: person.equipment.map((item): Cell[] => [
                    names.get(item.id) ?? '',
                    day(item.expiresOn) || 'Sin entregar',
                  ]),
                },
                {
                  title: 'Capacitación, hoy',
                  columns: [
                    { title: 'Curso', width: 0.6 },
                    { title: 'Vale hasta', width: 0.4 },
                  ],
                  rows: [
                    ['Inducción', day(person.inductionExpiresOn) || 'Sin hacer'],
                    ...person.courses.map((one): Cell[] => [
                      one.name,
                      day(one.expiresOn) || 'Sin hacer',
                    ]),
                  ],
                },
              ]
            : []),
        ],
      };
    });
  }

  /** For the yearly statistics. Without the health of each person. */
  year(manager: Manager, year: string): Promise<Report> {
    return this.database.withCompany(manager.companyId, async (tx) => {
      const found = (
        await this.accidents.read(
          tx,
          and(
            gte(accidents.occurredOn, `${year}-01-01`),
            lte(accidents.occurredOn, `${year}-12-31`),
          ),
        )
      ).filter((one) => !one.voidedBy);
      const names = await this.people.kinds(
        tx,
        found.flatMap(({ personId }) => (personId ? [personId] : [])),
      );
      const hurt = found.filter((one) => one.personId);
      const inPlant = hurt.filter((one) => one.place !== 'commute');
      const now = today();
      const lost = (list: Row[]) => list.reduce((sum, one) => sum + lostDays(one, now), 0);
      return {
        ...(await this.reports.heading(tx, manager)),
        title: 'Accidentes del año',
        about: year,
        facts: [
          ['Accidentes', `${inPlant.length}`],
          ['Con días sin trabajar', `${inPlant.filter((one) => one.stoppedOn).length}`],
          ['Días sin trabajar', `${lost(inPlant)}`],
          ['Muertes', `${inPlant.filter((one) => one.fatal).length}`],
          ['Accidentes de trayecto', `${hurt.length - inPlant.length}`],
          ['Días sin trabajar, de trayecto', `${lost(hurt) - lost(inPlant)}`],
          ['Incidentes sin lesión', `${found.length - hurt.length}`],
        ],
        sections: [
          {
            title: 'Accidentes e incidentes',
            columns: [
              { title: 'Fecha', width: 0.1 },
              { title: 'Hora', width: 0.07 },
              { title: 'Persona', width: 0.18 },
              { title: 'Tipo', width: 0.12 },
              { title: 'Lugar', width: 0.2 },
              { title: 'Forma', width: 0.18 },
              { title: 'Lo causó', width: 0.15 },
              { title: 'Días sin trabajar', width: 0.1 },
              { title: 'Aviso al INS', width: 0.1 },
            ],
            rows: found.map((one) => {
              const person = names.get(one.personId ?? '');
              return [
                day(one.occurredOn),
                one.occurredAt,
                person?.name ?? 'Nadie salió lesionado',
                person ? (person.kind === 'contractor' ? 'Contratista' : 'Planta') : 'Incidente',
                `${accidentPlaces[one.place]}: ${one.where}`,
                one.form ? accidentForms[one.form] : '',
                one.agent ? accidentAgents[one.agent] : '',
                lostDays(one, now),
                day(one.reportedOn),
              ];
            }),
          },
        ],
      };
    });
  }
}

const parts = ({ bodyParts: hurt }: Row) => (hurt ?? []).map((part) => bodyParts[part]).join(', ');
