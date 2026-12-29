import { z } from 'zod';

export const ENV = Symbol('ENV');

const envSchema = z.object({
  APP_URL: z.url(),
  APP_DATABASE_URL: z.url(),
  AUTH_DATABASE_URL: z.url(),
  AUTH_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  MICROSOFT_CLIENT_ID: z.string().default(''),
  MICROSOFT_CLIENT_SECRET: z.string().default(''),
});

export type Env = z.infer<typeof envSchema>;

export function readEnv(source: NodeJS.ProcessEnv): Env {
  return envSchema.parse(source);
}
