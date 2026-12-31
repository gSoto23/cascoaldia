import { z } from 'zod';
import { daySchema, deliverySchema, sizesSchema } from './equipment.js';
import { attemptSchema } from './induction.js';

/** A cédula has 9 digits, and a foreigner's document up to 12. Kept without dashes. */
export const idNumberSchema = z
  .string()
  .transform((written) => written.replace(/[\s-]/g, '').replace(/^0(?=\d{9}$)/, ''))
  .pipe(z.string().regex(/^[1-9]\d{8,11}$/));

/** As people read a cédula: 1-9999-0101. */
export const writtenIdNumber = (id: string) => id.replace(/^(\d)(\d{4})(\d{4})$/, '$1-$2-$3');

const name = z.string().trim().min(3).max(120);

/** Who to call if something happens to them. */
export const emergencySchema = z.object({
  name: z.string().trim().min(2).max(120),
  /** Kept without spaces or dashes. Outside Costa Rica it starts with a `+`. */
  phone: z
    .string()
    .transform((written) => written.replace(/[\s().-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{8,15}$/)),
});
export type Emergency = z.infer<typeof emergencySchema>;

/** As people read a phone: 8888-0000. */
export const writtenPhone = (phone: string) => phone.replace(/^(\d{4})(\d{4})$/, '$1-$2');

export const personInputSchema = z.object({
  idNumber: idNumberSchema,
  name,
  positionId: z.uuid(),
  /** Contractors bring their equipment, and have none. */
  sizes: sizesSchema,
  /** Empty until the manager or the person writes it. */
  emergency: emergencySchema.nullable(),
});
export type PersonInput = z.infer<typeof personInputSchema>;

/** One row of the spreadsheet. The position comes by name. */
export const importRowSchema = z.object({
  idNumber: idNumberSchema,
  name,
  position: z.string().trim().min(1).max(80),
  /** Optional in the file, like the contact: empty leaves the one that was there. */
  sizes: sizesSchema,
  emergency: emergencySchema.nullable(),
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importSchema = z
  .object({ rows: z.array(importRowSchema).min(1).max(2000) })
  .refine(({ rows }) => new Set(rows.map((r) => r.idNumber)).size === rows.length);

export const importResultSchema = z.object({
  created: z.int(),
  updated: z.int(),
  newPositions: z.array(z.string()),
});
export type ImportResult = z.infer<typeof importResultSchema>;

export const personSchema = z.object({
  id: z.uuid(),
  kind: z.enum(['plant', 'contractor']),
  /** Empty only for contractors who came before it was asked for. */
  idNumber: z.string().nullable(),
  name: z.string(),
  sizes: sizesSchema,
  emergency: emergencySchema.nullable(),
  badgeCode: z.string(),
  photoId: z.uuid().nullable(),
  /** The person sent it, and it waits for the manager. The gate never sees it. */
  proposedPhotoId: z.uuid().nullable(),
  position: z.object({ id: z.uuid(), name: z.string() }),
  /** What the position needs. Without a date, it was never delivered. */
  equipment: z.array(z.object({ id: z.uuid(), expiresOn: daySchema.nullable() })),
  /** Without a date, the induction was never passed. */
  inductionExpiresOn: daySchema.nullable(),
  /** Besides the induction. */
  courses: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      required: z.boolean(),
      /** Given to this person, and not only to their position. */
      own: z.boolean(),
      expiresOn: daySchema.nullable(),
    }),
  ),
});
export type Person = z.infer<typeof personSchema>;

export const peopleSchema = z.object({ today: daySchema, people: z.array(personSchema) });
export type People = z.infer<typeof peopleSchema>;

export const personDetailSchema = z.object({
  today: daySchema,
  person: personSchema,
  deliveries: z.array(deliverySchema),
  /** Of the induction and of the other courses. */
  exams: z.array(attemptSchema),
  inductionLinkExpiresOn: daySchema.nullable(),
  /** Whether they already chose a PIN for their profile. */
  hasPin: z.boolean(),
});
export type PersonDetail = z.infer<typeof personDetailSchema>;

/** To search without accents or capital letters. */
export const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** To search with dashes or without them. */
export const idNumberText = (id: string | null) => (id ? `${id} ${writtenIdNumber(id)}` : '');

export const createdSchema = z.object({ id: z.uuid() });

/** Refusals the screens explain. */
export const conflictSchema = z.object({
  code: z.enum([
    'ID_NUMBER_TAKEN',
    'NAME_TAKEN',
    'PIN_TOO_EASY',
    'IMAGE_REJECTED',
    'SIGNATURE_EMPTY',
    'LOGO_INVISIBLE',
    'DOCUMENT_REJECTED',
    'MEDIA_REJECTED',
    'MEDIA_FULL',
    'SPEECH_FULL',
    'SPEECH_FAILED',
    'COURSE_CHANGED',
    'EXAM_CHANGED',
    'TOO_MANY_ATTEMPTS',
    'TOO_MANY_ROWS',
    'EMAIL_TAKEN',
    'ADDRESS_TAKEN',
    'MAIL_NOT_SENT',
    'INVITATIONS_FULL',
    'REQUEST_CHANGED',
    'REQUESTS_FULL',
    'JOINS_FULL',
    'COPY_BUSY',
    'ACCIDENT_FOLLOWED',
  ]),
});
export type Conflict = z.infer<typeof conflictSchema>;
