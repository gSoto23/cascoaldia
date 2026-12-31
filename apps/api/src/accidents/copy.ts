import {
  accidentAgents,
  accidentForms,
  accidentPlaces,
  accidentTraumas,
  bodyParts,
  equipmentUse,
} from '@radarepp/schema';
import { day, noted, type Topic, yes } from '../copies/topic.js';
import { accidents, accidentSettings } from './schema.js';

export const accidentTopics: Topic[] = [
  {
    name: 'Accidentes',
    tables: ['accidents'],
    columns: [
      ['Fecha', 0.12],
      ['Hora', 0.08],
      ['Persona', 0.3],
      ['Horario de ese día', 0.2],
      ['Lugar', 0.4],
      ['Ruta', 0.4],
      ['Qué hacía', 0.5],
      ['Qué pasó', 0.5],
      ['Usaba su equipo', 0.2],
      ['Testigos', 0.4],
      ['Forma', 0.3],
      ['Lo causó', 0.3],
      ['Lesión', 0.2],
      ['Partes del cuerpo', 0.3],
      ['Detalle', 0.4],
      ['Primeros auxilios', 0.4],
      ['Falleció', 0.1],
      ['Dejó de trabajar el', 0.12],
      ['Volvió el', 0.12],
      ['Aviso al INS', 0.12],
      ['Caso', 0.2],
      ['Qué se hizo mal', 0.4],
      ['Qué estaba mal', 0.4],
      ['Por qué pudo pasar', 0.5],
      ['Acciones', 0.6],
      ['Lo registró', 0.25],
      ['Nota', 0.4],
    ],
    rows: async (tx, { limit, offset }, names) =>
      (
        await tx
          .select()
          .from(accidents)
          .orderBy(accidents.createdAt, accidents.id)
          .limit(limit)
          .offset(offset)
      ).map((one) => [
        day(one.occurredOn),
        one.occurredAt,
        names.get(one.personId ?? '') ?? 'Nadie salió lesionado',
        one.shift,
        `${accidentPlaces[one.place]}: ${one.where}`,
        one.route,
        one.activity,
        one.story,
        equipmentUse[one.equipment],
        one.witnesses.map(({ name, contact }) => `${name} ${contact}`.trim()).join('\n'),
        one.form ? accidentForms[one.form] : '',
        one.agent ? accidentAgents[one.agent] : '',
        one.trauma ? accidentTraumas[one.trauma] : '',
        (one.bodyParts ?? []).map((part) => bodyParts[part]).join(', '),
        one.injuryDetail ?? '',
        one.firstAid ?? '',
        yes(one.fatal),
        day(one.stoppedOn),
        day(one.returnedOn),
        day(one.reportedOn),
        one.caseNumber,
        one.study?.acts ?? '',
        one.study?.conditions ?? '',
        one.study?.roots ?? '',
        (one.study?.actions ?? [])
          .map(({ what, who, dueOn, done }) => `${what} (${who}, ${dueOn}${done ? ', hecha' : ''})`)
          .join('\n'),
        one.registeredBy,
        noted(one.voidReason, one.voidedBy),
      ]),
  },
  {
    name: 'Datos para avisar accidentes',
    tables: ['accident_settings'],
    columns: [
      ['Contar desde', 0.14],
      ['Póliza', 0.2],
      ['Lugar de trabajo', 0.4],
      ['Correo', 0.3],
      ['Teléfono', 0.2],
      ['Representante', 0.4],
    ],
    rows: async (tx, { limit, offset }) =>
      (
        await tx
          .select()
          .from(accidentSettings)
          .orderBy(accidentSettings.companyId)
          .limit(limit)
          .offset(offset)
      ).map((one) => [
        day(one.countingFrom),
        one.policy,
        one.workplace,
        one.email,
        one.phone,
        one.representative,
      ]),
  },
];
