import { z } from 'zod';
import { daySchema } from './equipment.js';

/** Working days to tell the people and the agency, from the day it happened. */
export const TELL_DAYS = 5;
/** Chosen one by one. For more there is `everyone`. */
export const MAX_AFFECTED = 300;

const text = z.string().trim().min(3).max(2000);

/** What the law asks to tell, at least. The same text goes to the people and to the agency. */
const tellingSchema = z.object({
  nature: text,
  data: text,
  actions: text,
  /** Where to learn more. */
  contact: z.string().trim().min(3).max(200),
});

export const incidentInputSchema = tellingSchema
  .extend({
    occurredOn: daySchema,
    knownOn: daySchema,
    /** All of the list, also those who left: their data is still kept. */
    everyone: z.boolean(),
    people: z.array(z.uuid()).max(MAX_AFFECTED),
    /** Those who are not on the list, like an emergency contact. */
    others: z.string().trim().max(2000),
  })
  .refine(({ everyone, people, others }) => everyone || people.length > 0 || others.length > 0)
  .refine(({ occurredOn, knownOn }) => occurredOn <= knownOn);
export type IncidentInput = z.infer<typeof incidentInputSchema>;

export const incidentToldSchema = z.object({
  who: z.enum(['people', 'agency']),
  on: daySchema,
  how: z.string().trim().min(3).max(500),
});
export type IncidentTold = z.infer<typeof incidentToldSchema>;

export const incidentEndSchema = z.object({
  /** `dismissed` is for what turned out to touch no data. */
  outcome: z.enum(['closed', 'dismissed']),
  review: text,
});
export type IncidentEnd = z.infer<typeof incidentEndSchema>;

const doneSchema = z.object({ on: daySchema, by: z.string(), how: z.string() }).nullable();

export const incidentSchema = tellingSchema.extend({
  id: z.uuid(),
  occurredOn: daySchema,
  knownOn: daySchema,
  /** The last day to tell them. */
  dueOn: daySchema,
  everyone: z.boolean(),
  /** How many of the list. */
  affected: z.number().int(),
  others: z.string(),
  registeredBy: z.string(),
  peopleTold: doneSchema,
  agencyTold: doneSchema,
  end: z
    .object({
      on: daySchema,
      by: z.string(),
      outcome: incidentEndSchema.shape.outcome,
      review: z.string(),
    })
    .nullable(),
});
export type Incident = z.infer<typeof incidentSchema>;

/** Still without telling someone who has to know. */
export const isUntold = ({ end, peopleTold, agencyTold }: Incident) =>
  !end && !(peopleTold && agencyTold);

export const incidentsSchema = z.object({ today: daySchema, incidents: z.array(incidentSchema) });
export type Incidents = z.infer<typeof incidentsSchema>;

export const incidentDetailSchema = z.object({
  today: daySchema,
  incident: incidentSchema,
  /** Empty when it is everyone. */
  people: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export type IncidentDetail = z.infer<typeof incidentDetailSchema>;

/** As an affected person sees it in the profile. */
export const incidentNoticeSchema = tellingSchema.extend({
  id: z.uuid(),
  occurredOn: daySchema,
  toldOn: daySchema,
});
export type IncidentNotice = z.infer<typeof incidentNoticeSchema>;
export const incidentNoticesSchema = z.object({ notices: z.array(incidentNoticeSchema) });
