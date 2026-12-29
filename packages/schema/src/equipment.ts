import { z } from 'zod';

const shortText = z.string().trim().min(1).max(80);
const tip = z.string().trim().max(160);

/** Calendar day in Costa Rica, as `2026-12-29`. */
export const daySchema = z.iso.date();

/** Drawings the app has for equipment. */
export const pictureSchema = z.enum([
  'helmet',
  'glasses',
  'gloves',
  'shoes',
  'earplugs',
  'vest',
  'other',
]);
export type Picture = z.infer<typeof pictureSchema>;

export const equipmentInputSchema = z.object({
  name: shortText,
  picture: pictureSchema,
  lifeDays: z.int().min(1).max(3650),
  /** It is bought by size. */
  sized: z.boolean(),
  doTip: tip,
  dontTip: tip,
});
export type EquipmentInput = z.infer<typeof equipmentInputSchema>;

export const equipmentSchema = equipmentInputSchema.extend({ id: z.uuid() });
export type Equipment = z.infer<typeof equipmentSchema>;

export const positionInputSchema = z.object({
  name: shortText,
  equipmentIds: z.array(z.uuid()).max(50),
});
export type PositionInput = z.infer<typeof positionInputSchema>;

export const positionSchema = positionInputSchema.extend({ id: z.uuid() });
export type Position = z.infer<typeof positionSchema>;

/** Everything the screens need to draw equipment and positions. */
export const catalogSchema = z.object({
  equipment: z.array(equipmentSchema),
  positions: z.array(positionSchema),
});
export type Catalog = z.infer<typeof catalogSchema>;

export const deliveryInputSchema = z.object({
  /** Chosen by the phone, so sending it twice saves it once. */
  id: z.uuid(),
  personId: z.uuid(),
  equipmentIds: z.array(z.uuid()).min(1).max(50),
  /** PNG in base64. */
  signature: z.base64().max(200_000),
});
export type DeliveryInput = z.infer<typeof deliveryInputSchema>;

/** The manager looked at what a contractor brought: nothing is handed out, so nobody signs. */
export const checkInputSchema = z.object({
  id: z.uuid(),
  equipmentIds: z.array(z.uuid()).min(1).max(50),
  validUntil: daySchema,
});
export type CheckInput = z.infer<typeof checkInputSchema>;

export const correctionInputSchema = z.object({ reason: z.string().trim().min(3).max(300) });
export type CorrectionInput = z.infer<typeof correctionInputSchema>;

export const deliverySchema = z.object({
  id: z.uuid(),
  kind: z.enum(['delivered', 'checked']),
  deliveredOn: daySchema,
  deliveredBy: z.string(),
  items: z.array(z.object({ name: z.string(), expiresOn: daySchema })),
  correction: z.object({ reason: z.string(), correctedBy: z.string() }).nullable(),
});
export type Delivery = z.infer<typeof deliverySchema>;
