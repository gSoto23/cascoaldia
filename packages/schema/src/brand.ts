import { z } from 'zod';

/** `#1557d6`, as the browser gives it. */
export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/);

export const brandInputSchema = z.object({ color: colorSchema.nullable() });
export type BrandInput = z.infer<typeof brandInputSchema>;

export const brandSchema = brandInputSchema.extend({
  /** Changes with the logo, so the browser asks for it again. Null until there is one. */
  logoId: z.uuid().nullable(),
});
export type Brand = z.infer<typeof brandSchema>;
