import { PAPERS, PERMIT_PROBLEMS } from '@radarepp/rules';
import { z } from 'zod';
import { daySchema } from './equipment.js';
import { idNumberSchema } from './people.js';

/** The largest file that a company can send. */
export const MAX_DOCUMENT_MEGABYTES = 10;

const text = (max: number) => z.string().trim().max(max);

/** What a company can be asked for. Each one starts turned off. */
export const REQUIREMENTS = PAPERS;
export const requirementSchema = z.enum(REQUIREMENTS);
export type Requirement = z.infer<typeof requirementSchema>;

export const contractorInputSchema = z.object({
  name: text(120).min(2),
  legalId: text(30),
  contactName: text(120),
  contactEmail: z.union([z.literal(''), z.email().max(200)]),
  contactPhone: text(30),
  requirements: z.array(requirementSchema).refine((list) => new Set(list).size === list.length),
});
export type ContractorInput = z.infer<typeof contractorInputSchema>;

/** One required document today. `expiresOn` belongs to the approved one that lasts longest. */
export const requirementStateSchema = z.object({
  kind: requirementSchema,
  state: z.enum(['missing', 'expired', 'valid']),
  expiresOn: daySchema.nullable(),
});
export type RequirementState = z.infer<typeof requirementStateSchema>;

/** Why someone does not pass because of their company or their permit. */
export const workerProblemSchema = z.enum(PERMIT_PROBLEMS);
export type WorkerProblem = z.infer<typeof workerProblemSchema>;

export const contractorsSchema = z.object({
  today: daySchema,
  contractors: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      requirements: z.array(requirementStateSchema),
      workers: z.int(),
      /** Documents and people waiting for the manager. */
      waiting: z.int(),
    }),
  ),
});
export type Contractors = z.infer<typeof contractorsSchema>;

export const documentSchema = z.object({
  id: z.uuid(),
  kind: requirementSchema,
  expiresOn: daySchema,
  status: z.enum(['pending', 'approved', 'returned']),
  reason: z.string().nullable(),
  reviewedBy: z.string().nullable(),
  sentOn: daySchema,
});
export type ContractorDocument = z.infer<typeof documentSchema>;

export const workerSchema = z.object({
  id: z.uuid(),
  idNumber: z.string().nullable(),
  name: z.string(),
  job: z.string(),
  /** Without it, the person still waits for the manager. */
  personId: z.uuid().nullable(),
  startsOn: daySchema.nullable(),
  endsOn: daySchema.nullable(),
  areas: z.string(),
  problems: z.array(workerProblemSchema),
});
export type Worker = z.infer<typeof workerSchema>;

export const contractorDetailSchema = z.object({
  today: daySchema,
  contractor: contractorInputSchema.extend({ id: z.uuid() }),
  requirements: z.array(requirementStateSchema),
  documents: z.array(documentSchema),
  workers: z.array(workerSchema),
  linkExpiresOn: daySchema.nullable(),
});
export type ContractorDetail = z.infer<typeof contractorDetailSchema>;

/** What the rule needs to know about a permit. */
export const permitSchema = z.object({
  startsOn: daySchema,
  endsOn: daySchema,
  papers: z.array(z.object({ kind: requirementSchema, expiresOn: daySchema.nullable() })),
  onPayroll: z.boolean(),
});

/** Every current permit, to know who passes. */
export const permitsSchema = z.object({
  permits: z.array(
    permitSchema.extend({
      personId: z.uuid(),
      contractor: z.object({ id: z.uuid(), name: z.string() }),
      areas: z.string(),
      problems: z.array(workerProblemSchema),
    }),
  ),
});
export type Permits = z.infer<typeof permitsSchema>;

export const documentUploadSchema = z.object({ kind: requirementSchema, expiresOn: daySchema });
export type DocumentUpload = z.infer<typeof documentUploadSchema>;

export const approvalSchema = z.object({
  /** As the manager read it on the document. */
  expiresOn: daySchema,
  /** Only for a payroll: who appears on it. */
  personIds: z.array(z.uuid()).max(2000),
});
export type Approval = z.infer<typeof approvalSchema>;

export const returnSchema = z.object({ reason: text(300).min(3) });

export const workerInputSchema = z.object({
  idNumber: idNumberSchema,
  name: text(120).min(3),
  job: text(80).min(1),
});
export type WorkerInput = z.infer<typeof workerInputSchema>;

export const permitInputSchema = z
  .object({
    startsOn: daySchema,
    endsOn: daySchema,
    areas: text(200).min(1),
    positionId: z.uuid(),
    /** Only the first time. It recognizes someone who already came, with any company. */
    idNumber: idNumberSchema.nullable(),
  })
  .refine(({ startsOn, endsOn }) => startsOn <= endsOn);
export type PermitInput = z.infer<typeof permitInputSchema>;

/** The token is shown once: the server only keeps its fingerprint. */
export const linkSchema = z.object({ token: z.string(), expiresOn: daySchema });

/** Header that carries the token of a link, of a contractor or of a person. */
export const LINK_HEADER = 'x-link';

/** What a company sees with its link: only its own things. */
export const contractorAccessSchema = z.object({
  today: daySchema,
  plant: z.string(),
  contractor: z.string(),
  linkExpiresOn: daySchema,
  requirements: z.array(
    requirementStateSchema.extend({
      waiting: z.boolean(),
      /** Why the last one came back, until another is sent. */
      returned: z.string().nullable(),
    }),
  ),
  workers: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      job: z.string(),
      endsOn: daySchema.nullable(),
    }),
  ),
});
export type ContractorAccess = z.infer<typeof contractorAccessSchema>;
