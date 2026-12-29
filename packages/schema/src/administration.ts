import { z } from 'zod';
import { daySchema } from './equipment.js';

export const companyInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  /** As it was agreed with the client. Nothing in the system depends on it. */
  plan: z.string().trim().max(60),
  active: z.boolean(),
});
export type CompanyInput = z.infer<typeof companyInputSchema>;

export const managerInputSchema = z.object({
  name: z.string().trim().min(3).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(200)),
});
export type ManagerInput = z.infer<typeof managerInputSchema>;

/** What the administrator of the platform sees: companies and who enters, and nothing inside. */
export const companiesSchema = z.object({
  companies: z.array(
    companyInputSchema.extend({
      id: z.uuid(),
      createdOn: daySchema,
      managers: z.array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          email: z.string(),
          /** Already has a password, or an outside account. */
          entered: z.boolean(),
        }),
      ),
    }),
  ),
});
export type Companies = z.infer<typeof companiesSchema>;
export type Company = Companies['companies'][number];
