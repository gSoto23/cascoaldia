import { z } from 'zod';

const shortText = z.string().trim().min(1).max(80);
const tip = z.string().trim().max(160);

/** Calendar day in Costa Rica, as `2026-12-29`. */
export const daySchema = z.iso.date();

/** Drawings the app has for equipment. */
export const pictureSchema = z.enum([
  'helmet',
  'bumpcap',
  'chinstrap',
  'glasses',
  'goggles',
  'faceshield',
  'weldingmask',
  'earplugs',
  'earmuffs',
  'mask',
  'halfmask',
  'fullmask',
  'gloves',
  'sleeves',
  'vest',
  'shirt',
  'trousers',
  'coverall',
  'raincoat',
  'apron',
  'harness',
  'lifeline',
  'belt',
  'shoes',
  'other',
]);
export type Picture = z.infer<typeof pictureSchema>;

/** Nobody wears the same size of everything. */
export const sizeKindSchema = z.enum(['clothes', 'trousers', 'shoes', 'gloves', 'respirator']);
export type SizeKind = z.infer<typeof sizeKindSchema>;

export const sizeNames: Record<SizeKind, string> = {
  clothes: 'ropa',
  trousers: 'pantalón',
  shoes: 'calzado',
  gloves: 'guantes',
  respirator: 'respirador',
};

/** `calzado y respirador` */
export const listedSizes = (kinds: SizeKind[]) =>
  new Intl.ListFormat('es').format(kinds.map((kind) => sizeNames[kind]));

/** Written the same way, so two people with the same size are ordered together. */
export const sizeSchema = z.string().trim().toUpperCase().min(1).max(10);

/** Only the ones that are known. */
export const sizesSchema = z.partialRecord(sizeKindSchema, sizeSchema);
export type Sizes = z.infer<typeof sizesSchema>;

/** As people read them: `Ropa M, guantes L`. */
export const writtenSizes = (sizes: Sizes) => {
  const text = sizeKindSchema.options
    .flatMap((kind) => (sizes[kind] ? [`${sizeNames[kind]} ${sizes[kind]}`] : []))
    .join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** What is usually bought by size, and by which one. */
export const usualSizes: Partial<Record<Picture, SizeKind>> = {
  halfmask: 'respirator',
  fullmask: 'respirator',
  gloves: 'gloves',
  vest: 'clothes',
  shirt: 'clothes',
  trousers: 'trousers',
  coverall: 'clothes',
  raincoat: 'clothes',
  harness: 'clothes',
  shoes: 'shoes',
};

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

/** The size it is bought by. Null when it is not. */
export const sizeKindOf = ({ picture, sized }: Pick<Equipment, 'picture' | 'sized'>) =>
  sized ? (usualSizes[picture] ?? 'clothes') : null;

/** The sizes someone needs for those things, once each. */
export const sizeKindsOf = (items: Pick<Equipment, 'picture' | 'sized'>[]): SizeKind[] =>
  sizeKindSchema.options.filter((kind) => items.some((item) => sizeKindOf(item) === kind));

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
