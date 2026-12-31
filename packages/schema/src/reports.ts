import { z } from 'zod';
import { daySchema } from './equipment.js';

export const formatSchema = z.enum(['pdf', 'xlsx']);
export type Format = z.infer<typeof formatSchema>;

/** More lines than this do not fit in one report. */
export const MAX_REPORT_ROWS = 5000;

/** What can be taken out between two days. */
export const reportKindSchema = z.enum(['entries', 'deliveries', 'inductions']);
export type ReportKind = z.infer<typeof reportKindSchema>;

export const rangeSchema = z
  .object({ from: daySchema, to: daySchema })
  .refine(({ from, to }) => from <= to);
export type Range = z.infer<typeof rangeSchema>;

/** The first ones found of everyone with a history, also of those who left. */
export const reportPeopleSchema = z.object({
  found: z.int(),
  people: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      position: z.string(),
      idNumber: z.string().nullable(),
      active: z.boolean(),
    }),
  ),
});
export type ReportPeople = z.infer<typeof reportPeopleSchema>;
