import { z } from 'zod';
import { daySchema } from './equipment.js';

/** What the law lets anyone ask about their own data. */
export const requestKindSchema = z.enum(['copy', 'correct', 'delete']);
export type RequestKind = z.infer<typeof requestKindSchema>;

export const requestName: Record<RequestKind, string> = {
  copy: 'Una copia de sus datos',
  correct: 'Corregir sus datos',
  delete: 'Borrar sus datos, o dejar de usarlos',
};

/** Working days to answer, and also for the person to complete what was missing. */
export const ANSWER_DAYS = 5;
/** Open at once for one person. More would only fill the list of the manager. */
export const MAX_OPEN_REQUESTS = 5;

const text = z.string().trim().min(3).max(1000);

const askedFields = z.object({
  /** Chosen by the phone, so sending it twice saves it once. */
  id: z.uuid(),
  kind: requestKindSchema,
  /** Only a copy needs no explanation. */
  detail: z.string().trim().max(1000),
});
const explained = ({ kind, detail }: { kind: RequestKind; detail: string }) =>
  kind === 'copy' || detail.length >= 3;

/** From the profile, where the PIN says who they are. */
export const ownRequestInputSchema = askedFields.refine(explained);
export type OwnRequestInput = z.infer<typeof ownRequestInputSchema>;

/** On paper or in person, and written here by the manager. */
export const requestInputSchema = askedFields
  .extend({
    /** Null for someone who is not on the list, like an emergency contact. */
    personId: z.uuid().nullable(),
    name: z.string().trim().min(3).max(120),
    /** Where to answer them. */
    contact: z.string().trim().min(3).max(200),
    receivedOn: daySchema,
    /** The manager saw who they are, or the paper of who represents them. */
    identified: z.literal(true),
  })
  .refine(explained);
export type RequestInput = z.infer<typeof requestInputSchema>;

export const requestTextSchema = z.object({ text });
export const requestAnswerSchema = z.object({ outcome: z.enum(['done', 'refused']), text });
export type RequestAnswer = z.infer<typeof requestAnswerSchema>;

/** As the person sees it. */
export const ownRequestSchema = z.object({
  id: z.uuid(),
  kind: requestKindSchema,
  detail: z.string(),
  receivedOn: daySchema,
  /** `waiting` is for the person, and `open` for the plant. */
  state: z.enum(['open', 'waiting', 'done', 'refused']),
  /** The last day of whoever has to move. */
  dueOn: daySchema,
  question: z.string().nullable(),
  reply: z.string().nullable(),
  answer: z.string().nullable(),
  answeredOn: daySchema.nullable(),
});
export type OwnRequest = z.infer<typeof ownRequestSchema>;
export const ownRequestsSchema = z.object({ requests: z.array(ownRequestSchema) });

export const dataRequestSchema = ownRequestSchema.extend({
  personId: z.uuid().nullable(),
  name: z.string(),
  contact: z.string(),
  /** Null when it came from the profile. */
  registeredBy: z.string().nullable(),
  askedOn: daySchema.nullable(),
  repliedOn: daySchema.nullable(),
  answeredBy: z.string().nullable(),
});
export type DataRequest = z.infer<typeof dataRequestSchema>;

/** Those that wait go first, by their last day. */
export const dataRequestsSchema = z.object({
  today: daySchema,
  requests: z.array(dataRequestSchema),
});
export type DataRequests = z.infer<typeof dataRequestsSchema>;

/** `active` says if the person can still be corrected on their page. */
export const requestDetailSchema = z.object({
  today: daySchema,
  request: dataRequestSchema,
  active: z.boolean(),
});
export type RequestDetail = z.infer<typeof requestDetailSchema>;
