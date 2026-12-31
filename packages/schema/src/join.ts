import { z } from 'zod';
import { idNumberSchema } from './people.js';

/** What was not approved by then, or was approved and not used, is erased. */
export const JOIN_DAYS = 3;
/** Waiting at the same time in one company. */
export const MAX_JOINS = 300;

export const joinInputSchema = z.object({
  idNumber: idNumberSchema,
  name: z.string().trim().min(3).max(120),
});
export type JoinInput = z.infer<typeof joinInputSchema>;

/** What the phone that asked sees. */
export const joinSchema = z.object({
  plant: z.string(),
  name: z.string(),
  /** The same one on both screens: it tells this phone from another that wrote the same cédula. */
  code: z.string(),
  state: z.enum(['waiting', 'approved', 'refused']),
});
export type Join = z.infer<typeof joinSchema>;

export const joinsSchema = z.object({
  joins: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      idNumber: z.string(),
      code: z.string(),
      /** Who has that cédula on the list. Null when they have to be added. */
      person: z
        .object({ id: z.uuid(), name: z.string(), position: z.string(), hasPin: z.boolean() })
        .nullable(),
    }),
  ),
});
export type Joins = z.infer<typeof joinsSchema>;

/** The position is only for someone who is not on the list. */
export const joinApprovalSchema = z.object({ positionId: z.uuid().nullable() });
export type JoinApproval = z.infer<typeof joinApprovalSchema>;
