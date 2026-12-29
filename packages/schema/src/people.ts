import { z } from 'zod';
import { daySchema, deliverySchema } from './equipment.js';
import { attemptSchema } from './induction.js';

const employeeNumber = z.string().trim().min(1).max(30);
const name = z.string().trim().min(3).max(120);
const size = z.string().trim().min(1).max(10);

/** The plant gives its own people a number and a size. Contractors have neither. */
export const personInputSchema = z.object({
  employeeNumber: employeeNumber.nullable(),
  name,
  positionId: z.uuid(),
  size: size.nullable(),
});
export type PersonInput = z.infer<typeof personInputSchema>;

/** One row of the spreadsheet. The position comes by name. */
export const importRowSchema = z.object({
  employeeNumber,
  name,
  position: z.string().trim().min(1).max(80),
  size,
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importSchema = z
  .object({ rows: z.array(importRowSchema).min(1).max(2000) })
  .refine(({ rows }) => new Set(rows.map((r) => r.employeeNumber)).size === rows.length);

export const importResultSchema = z.object({
  created: z.int(),
  updated: z.int(),
  newPositions: z.array(z.string()),
});
export type ImportResult = z.infer<typeof importResultSchema>;

export const personSchema = z.object({
  id: z.uuid(),
  kind: z.enum(['plant', 'contractor']),
  employeeNumber: z.string().nullable(),
  name: z.string(),
  size: z.string().nullable(),
  badgeCode: z.string(),
  photoId: z.uuid().nullable(),
  position: z.object({ id: z.uuid(), name: z.string() }),
  /** What the position needs. Without a date, it was never delivered. */
  equipment: z.array(z.object({ id: z.uuid(), expiresOn: daySchema.nullable() })),
  /** Without a date, the induction was never passed. */
  inductionExpiresOn: daySchema.nullable(),
});
export type Person = z.infer<typeof personSchema>;

export const peopleSchema = z.object({ today: daySchema, people: z.array(personSchema) });
export type People = z.infer<typeof peopleSchema>;

export const personDetailSchema = z.object({
  today: daySchema,
  person: personSchema,
  deliveries: z.array(deliverySchema),
  inductions: z.array(attemptSchema),
  inductionLinkExpiresOn: daySchema.nullable(),
});
export type PersonDetail = z.infer<typeof personDetailSchema>;

export const createdSchema = z.object({ id: z.uuid() });

/** Refusals the screens explain. */
export const conflictSchema = z.object({
  code: z.enum([
    'EMPLOYEE_NUMBER_TAKEN',
    'NAME_TAKEN',
    'IMAGE_REJECTED',
    'SIGNATURE_EMPTY',
    'DOCUMENT_REJECTED',
    'COURSE_CHANGED',
    'TOO_MANY_ATTEMPTS',
    'TOO_MANY_ROWS',
    'EMAIL_TAKEN',
    'MAIL_NOT_SENT',
  ]),
});
export type Conflict = z.infer<typeof conflictSchema>;
