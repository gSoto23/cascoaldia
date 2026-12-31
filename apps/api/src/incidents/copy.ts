import { day, type Topic, yes } from '../copies/topic.js';
import { incidentPeople, incidents } from './schema.js';

const outcomes = { closed: 'Cerrado', dismissed: 'No afectó datos' };

export const incidentTopics: Topic[] = [
  {
    name: 'Incidentes',
    tables: ['incidents'],
    columns: [
      ['Código', 0.3],
      ['Ocurrió el', 0.12],
      ['Se supo el', 0.12],
      ['Qué pasó', 0.5],
      ['Datos comprometidos', 0.4],
      ['Qué se hizo', 0.5],
      ['Dónde informarse', 0.3],
      ['Toda la lista', 0.12],
      ['Fuera de la lista', 0.4],
      ['Lo registró', 0.25],
      ['Avisado a las personas', 0.14],
      ['Por', 0.25],
      ['Cómo', 0.4],
      ['Avisado a la PRODHAB', 0.14],
      ['Por', 0.25],
      ['Cómo', 0.4],
      ['Resultado', 0.16],
      ['Revisión', 0.5],
      ['Lo cerró', 0.25],
      ['El', 0.12],
    ],
    rows: async (tx, { limit, offset }) =>
      (
        await tx
          .select()
          .from(incidents)
          .orderBy(incidents.createdAt, incidents.id)
          .limit(limit)
          .offset(offset)
      ).map((one) => [
        one.id,
        day(one.occurredOn),
        day(one.knownOn),
        one.nature,
        one.data,
        one.actions,
        one.contact,
        yes(one.everyone),
        one.others,
        one.registeredBy,
        day(one.peopleToldOn),
        one.peopleToldBy ?? '',
        one.peopleToldHow ?? '',
        day(one.agencyToldOn),
        one.agencyToldBy ?? '',
        one.agencyToldHow ?? '',
        one.outcome ? outcomes[one.outcome] : 'Abierto',
        one.review ?? '',
        one.endedBy ?? '',
        day(one.endedOn),
      ]),
  },
  {
    name: 'Personas afectadas',
    tables: ['incident_people'],
    columns: [
      ['Código del incidente', 0.4],
      ['Persona', 0.6],
    ],
    rows: async (tx, { limit, offset }, names) =>
      (
        await tx
          .select()
          .from(incidentPeople)
          .orderBy(incidentPeople.incidentId, incidentPeople.personId)
          .limit(limit)
          .offset(offset)
      ).map((one) => [one.incidentId, names.get(one.personId) ?? '']),
  },
];
