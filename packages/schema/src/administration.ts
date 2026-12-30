import { z } from 'zod';
import { roleSchema } from './access.js';
import { daySchema } from './equipment.js';

/** Words that the platform uses in its own addresses, or that would pass for it. */
const reserved = [
  'admin',
  'ajustes',
  'api',
  'app',
  'assets',
  'ayuda',
  'clave',
  'contratistas',
  'correo',
  'cuentas',
  'empresa',
  'entregar',
  'hoy',
  'induccion',
  'inducciones',
  'ingresos',
  'mail',
  'panel',
  'pedidos',
  'perfil',
  'personal',
  'plataforma',
  'porteria',
  'privacidad',
  'radarepp',
  'reportes',
  'soporte',
  'stage',
  'terminos',
  'www',
];

/** What identifies an account in its address: `planta-ejemplo` in radarepp.com/planta-ejemplo. */
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/)
  .refine((slug) => !reserved.includes(slug));

export const companyInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  /** As it was agreed with the client. Nothing in the system depends on it. */
  plan: z.string().trim().max(60),
  active: z.boolean(),
});
export type CompanyInput = z.infer<typeof companyInputSchema>;

export const managerInputSchema = z.object({
  name: z.string().trim().min(3).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(200)),
  role: roleSchema,
});
export type ManagerInput = z.infer<typeof managerInputSchema>;

export const managerRoleSchema = managerInputSchema.pick({ role: true });

const managerListSchema = z.array(
  z.object({
    id: z.uuid(),
    name: z.string(),
    email: z.string(),
    role: roleSchema,
    /** Already has a password, or an outside account. */
    entered: z.boolean(),
  }),
);
export type ManagerList = z.infer<typeof managerListSchema>;

/** Who enters one company, for the managers of that company. */
export const managersSchema = z.object({ managers: managerListSchema });
export type Managers = z.infer<typeof managersSchema>;

/** What the administrator of the platform sees: companies and who enters, and nothing inside. */
export const companiesSchema = z.object({
  companies: z.array(
    companyInputSchema.extend({
      id: z.uuid(),
      createdOn: daySchema,
      managers: managerListSchema,
    }),
  ),
});
export type Companies = z.infer<typeof companiesSchema>;
export type Company = Companies['companies'][number];
