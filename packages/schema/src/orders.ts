import { z } from 'zod';
import { daySchema, pictureSchema } from './equipment.js';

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

export const ordersSchema = z.object({
  /** What the people of the plant lack, or will. Contractors bring their own. */
  needs: z.array(
    z.object({
      equipmentId: z.uuid(),
      name: z.string(),
      picture: pictureSchema,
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
