import { z } from 'zod';
import { sizesSchema } from './equipment.js';
import { workerAccessSchema } from './induction.js';
import { ownEquipmentSchema } from './orders.js';
import { emergencySchema, idNumberSchema } from './people.js';

/** Changes with the text. Everyone is asked again. */
export const TERMS_VERSION = '3-provisional';

/** Of the text that asks to use the face. With another text, everyone is asked again. */
export const FACE_VERSION = '2-provisional';
export const faceInputSchema = z.object({
  allowed: z.boolean(),
  version: z.literal(FACE_VERSION),
});
export type FaceInput = z.infer<typeof faceInputSchema>;

export const pinSchema = z.string().regex(/^\d{4}$/);
export const newPinSchema = z.object({ pin: pinSchema });

/** Who a link is for, before there is a PIN. */
export const invitedSchema = z.object({ plant: z.string(), name: z.string() });

export const profileSignInSchema = z.object({
  idNumber: idNumberSchema,
  pin: pinSchema,
});
export type ProfileSignIn = z.infer<typeof profileSignInSchema>;

/** What comes after the cédula: asking to join, choosing a PIN, or writing it. */
export const entranceInputSchema = profileSignInSchema.pick({ idNumber: true });
export const entranceSchema = z.object({ next: z.enum(['join', 'choose', 'pin']) });
export type Entrance = z.infer<typeof entranceSchema>;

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
      sizes: sizesSchema,
      /** Empty for contractors, who bring their own. */
      equipment: z.array(ownEquipmentSchema),
      photoId: z.uuid().nullable(),
      photo: z.enum(['none', 'waiting', 'refused', 'approved']),
      /** If this person lets the station compare the face. Null when the plant does not use it. */
      face: z.boolean().nullable(),
    })
    .nullable(),
});
export type Profile = z.infer<typeof profileSchema>;
