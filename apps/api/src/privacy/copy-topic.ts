import { requestName } from '@radarepp/schema';
import { day, type Topic } from '../copies/topic.js';
import { dataRequests } from './schema.js';

export const requestsTopic: Topic = {
  name: 'Solicitudes sobre los datos',
  tables: ['data_requests'],
  columns: [
    ['Recibida el', 0.12],
    ['Persona', 0.3],
    ['Pidió', 0.3],
    ['Detalle', 0.5],
    ['Avisarle en', 0.3],
    ['La registró', 0.25],
    ['Se le preguntó', 0.4],
    ['El', 0.12],
    ['Contestó', 0.4],
    ['El', 0.12],
    ['Resultado', 0.14],
    ['Respuesta', 0.5],
    ['Respondió', 0.25],
    ['El', 0.12],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select()
        .from(dataRequests)
        .orderBy(dataRequests.createdAt, dataRequests.id)
        .limit(limit)
        .offset(offset)
    ).map((one) => [
      day(one.receivedOn),
      one.name,
      requestName[one.kind],
      one.detail,
      one.contact,
      one.registeredBy ?? 'Su perfil',
      one.question ?? '',
      day(one.askedOn),
      one.reply ?? '',
      day(one.repliedOn),
      one.outcome ? (one.outcome === 'done' ? 'Atendida' : 'No se aceptó') : 'Sin responder',
      one.answer ?? '',
      one.answeredBy ?? '',
      day(one.answeredOn),
    ]),
};
