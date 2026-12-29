import { z } from 'zod';
import { workerAccessSchema } from './induction.js';
import { ownEquipmentSchema } from './orders.js';
import { emergencySchema, idNumberSchema } from './people.js';

/** Changes with the text. Everyone is asked again. */
export const TERMS_VERSION = '1-provisional';

export const pinSchema = z.string().regex(/^\d{4}$/);
export const newPinSchema = z.object({ pin: pinSchema });

/** Who a link is for, before there is a PIN. */
export const invitedSchema = z.object({ plant: z.string(), name: z.string() });

export const profileSignInSchema = z.object({
  /** The address of the plant carries its id. The same person can work in two. */
  plant: z.uuid(),
  idNumber: idNumberSchema,
  pin: pinSchema,
});
export type ProfileSignIn = z.infer<typeof profileSignInSchema>;

/** How long a phone goes on without asking for the PIN. */
export const PHONE_DAYS = 90;
export const phoneTokenSchema = z.object({ token: z.string() });

export const termsInputSchema = z.object({ version: z.literal(TERMS_VERSION) });

export const profileSchema = invitedSchema.extend({
  /** Empty until the person accepts the terms. */
  own: workerAccessSchema
    .extend({
      kind: z.enum(['plant', 'contractor']),
      badgeCode: z.string(),
      emergency: emergencySchema.nullable(),
      /** Empty for contractors, who bring their own. */
      equipment: z.array(ownEquipmentSchema),
      photoId: z.uuid().nullable(),
      photo: z.enum(['none', 'waiting', 'refused', 'approved']),
    })
    .nullable(),
});
export type Profile = z.infer<typeof profileSchema>;
