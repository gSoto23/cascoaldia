import { z } from 'zod';

export const ENV = Symbol('ENV');

const envSchema = z.object({
  APP_DATABASE_URL: z.url(),
});

export type Env = z.infer<typeof envSchema>;

export function readEnv(source: NodeJS.ProcessEnv): Env {
  return envSchema.parse(source);
}
