import { z } from 'zod';

/** The signed-in manager. */
export const meSchema = z.object({
  name: z.string(),
  email: z.string(),
  company: z.object({ name: z.string() }),
});
export type Me = z.infer<typeof meSchema>;

/** Why the server refused a request, so the app knows which screen comes next. */
export const accessDeniedSchema = z.object({
  code: z.enum(['SIGN_IN_REQUIRED', 'SECOND_STEP_REQUIRED', 'COMPANY_REQUIRED']),
});
export type AccessDenied = z.infer<typeof accessDeniedSchema>;

/** Outside accounts this installation accepts. */
export const providersSchema = z.object({ google: z.boolean(), microsoft: z.boolean() });
export type Providers = z.infer<typeof providersSchema>;
