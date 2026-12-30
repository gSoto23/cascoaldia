import { z } from 'zod';
import { daySchema, pictureSchema, sizeKindSchema } from './equipment.js';

/** How far ahead an order looks. With 0, only what is missing today. */
export const ORDER_DAYS = [0, 30, 60, 90] as const;
export const orderDaysSchema = z.coerce.number().pipe(z.literal(ORDER_DAYS));

/** Empty when it is not bought by size. */
const size = z.string().max(10);

export const orderSchema = z.object({
  id: z.uuid(),
  orderedOn: daySchema,
  orderedBy: z.string(),
  cancelled: z.boolean(),
  items: z.array(z.object({ name: z.string(), size, quantity: z.int() })),
});
export type Order = z.infer<typeof orderSchema>;

export const replacementReasonSchema = z.enum(['worn', 'broken', 'lost', 'size']);
export type ReplacementReason = z.infer<typeof replacementReasonSchema>;

export const replacementInputSchema = z.object({
  equipmentId: z.uuid(),
  reason: replacementReasonSchema,
});
export type ReplacementInput = z.infer<typeof replacementInputSchema>;

/** The equipment of a worker, as they see it. */
export const ownEquipmentSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  picture: pictureSchema,
  sized: z.boolean(),
  expiresOn: daySchema.nullable(),
  /** Of the last replacement they asked for, until they receive it. */
  replacement: z.enum(['none', 'asked', 'ordered', 'refused']),
});
export type OwnEquipment = z.infer<typeof ownEquipmentSchema>;

export const ordersSchema = z.object({
  /** What workers asked to replace and have not received. The oldest first. */
  replacements: z.array(
    z.object({
      id: z.uuid(),
      person: z.object({ id: z.uuid(), name: z.string(), photoId: z.uuid().nullable() }),
      equipment: z.object({ id: z.uuid(), name: z.string() }),
      reason: replacementReasonSchema,
      askedOn: daySchema,
      ordered: z.boolean(),
    }),
  ),
  /** What the people of the plant lack, or will. Contractors bring their own. */
  needs: z.array(
    z.object({
      equipmentId: z.uuid(),
      name: z.string(),
      picture: pictureSchema,
      sized: z.boolean(),
      /** People it cannot be ordered for until their size is known. */
      unsized: z.int(),
      sizes: z.array(
        z.object({
          size,
          /** People nobody ordered it for. */
          needed: z.int(),
          /** People it was already ordered for, and who still wait. */
          ordered: z.int(),
        }),
      ),
    }),
  ),
  /** Who has to say their size, and of what. */
  unsized: z.array(z.object({ id: z.uuid(), name: z.string(), kinds: z.array(sizeKindSchema) })),
  /** The newest first. */
  orders: z.array(orderSchema),
});
export type Orders = z.infer<typeof ordersSchema>;

export const orderInputSchema = z.object({
  /** Chosen by the phone, so sending it twice saves it once. */
  id: z.uuid(),
  days: z.literal(ORDER_DAYS),
  items: z
    .array(z.object({ equipmentId: z.uuid(), size, quantity: z.int().min(1).max(9999) }))
    .min(1)
    .max(500)
    .refine(
      (items) =>
        new Set(items.map((item) => `${item.equipmentId} ${item.size}`)).size === items.length,
    ),
});
export type OrderInput = z.infer<typeof orderInputSchema>;
