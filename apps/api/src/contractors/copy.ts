import { type Requirement, requirementName, writtenIdNumber } from '@radarepp/schema';
import { eq } from 'drizzle-orm';
import { day, type FileList, pathOf, type Topic } from '../copies/topic.js';
import { documentKey } from './document-key.js';
import { contractorDocuments, contractors, contractorWorkers, payrollPeople } from './schema.js';

type Document = typeof contractorDocuments.$inferSelect;

const states = { pending: 'Por revisar', approved: 'Aprobado', returned: 'Devuelto' };

const named = (kinds: Requirement[]) => kinds.map((kind) => requirementName[kind]).join('\n');

const documentPath = ({ id, kind, fileType }: Document, contractor: string) =>
  pathOf(
    'documentos',
    `${contractor} ${requirementName[kind]}`,
    id,
    fileType === 'application/pdf' ? 'pdf' : 'jpg',
  );

const contractorsTopic: Topic = {
  name: 'Contratistas',
  tables: ['contractors'],
  columns: [
    ['Contratista', 0.35],
    ['Cédula jurídica', 0.16],
    ['Contacto', 0.3],
    ['Correo', 0.35],
    ['Teléfono', 0.16],
    ['Se le pide', 0.4],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select()
        .from(contractors)
        .orderBy(contractors.name, contractors.id)
        .limit(limit)
        .offset(offset)
    ).map((one) => [
      one.name,
      one.legalId,
      one.contactName,
      one.contactEmail,
      one.contactPhone,
      named(one.requirements),
    ]),
};

const documentsTopic: Topic = {
  name: 'Documentos de contratistas',
  tables: ['contractor_documents'],
  columns: [
    ['Llegó', 0.12],
    ['Contratista', 0.35],
    ['Documento', 0.32],
    ['Vale hasta', 0.12],
    ['Estado', 0.13],
    ['Motivo', 0.4],
    ['Revisó', 0.25],
    ['Archivo', 0.7],
  ],
  rows: async (tx, { limit, offset }) => {
    const found = await tx
      .select({ document: contractorDocuments, contractor: contractors.name })
      .from(contractorDocuments)
      .innerJoin(contractors, eq(contractors.id, contractorDocuments.contractorId))
      .orderBy(contractorDocuments.createdAt, contractorDocuments.id)
      .limit(limit)
      .offset(offset);
    return found.map(({ document, contractor }) => [
      day(document.createdAt),
      contractor,
      requirementName[document.kind],
      day(document.expiresOn),
      states[document.status],
      document.reason ?? '',
      document.reviewedBy ?? '',
      documentPath(document, contractor),
    ]);
  },
};

const payrollTopic: Topic = {
  name: 'Personas en las planillas',
  tables: ['payroll_people'],
  columns: [
    ['Persona', 0.3],
    ['Contratista', 0.35],
    ['Planilla', 0.7],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select({
          personId: payrollPeople.personId,
          document: contractorDocuments,
          contractor: contractors.name,
        })
        .from(payrollPeople)
        .innerJoin(contractorDocuments, eq(contractorDocuments.id, payrollPeople.documentId))
        .innerJoin(contractors, eq(contractors.id, contractorDocuments.contractorId))
        .orderBy(contractorDocuments.createdAt, contractorDocuments.id, payrollPeople.personId)
        .limit(limit)
        .offset(offset)
    ).map(({ personId, document, contractor }) => [
      names.get(personId) ?? '',
      contractor,
      documentPath(document, contractor),
    ]),
};

const workersTopic: Topic = {
  name: 'Gente de contratistas',
  tables: ['contractor_workers'],
  columns: [
    ['Contratista', 0.35],
    ['Nombre', 0.3],
    ['Cédula', 0.14],
    ['Trabajo', 0.3],
    ['Desde', 0.12],
    ['Hasta', 0.12],
    ['Áreas', 0.3],
    ['Autorizó', 0.25],
    ['Agregado el', 0.12],
    ['Salió el', 0.12],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select({ worker: contractorWorkers, contractor: contractors.name })
        .from(contractorWorkers)
        .innerJoin(contractors, eq(contractors.id, contractorWorkers.contractorId))
        .orderBy(contractorWorkers.createdAt, contractorWorkers.id)
        .limit(limit)
        .offset(offset)
    ).map(({ worker, contractor }) => [
      contractor,
      worker.name,
      worker.idNumber ? writtenIdNumber(worker.idNumber) : '',
      worker.job,
      day(worker.startsOn),
      day(worker.endsOn),
      worker.areas,
      worker.authorizedBy ?? (worker.personId ? '' : 'Sin autorizar'),
      day(worker.createdAt),
      day(worker.removedAt),
    ]),
};

export const contractorTopics = [contractorsTopic, documentsTopic, payrollTopic, workersTopic];

export const documentFiles: FileList = async (tx, companyId) =>
  (
    await tx
      .select({ document: contractorDocuments, contractor: contractors.name })
      .from(contractorDocuments)
      .innerJoin(contractors, eq(contractors.id, contractorDocuments.contractorId))
  ).map(({ document, contractor }) => ({
    path: documentPath(document, contractor),
    key: documentKey(companyId, document.id),
  }));
