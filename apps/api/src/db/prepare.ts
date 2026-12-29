import { z } from 'zod';
import { migrate } from './migrate.js';
import { seed } from './seed.js';

// Command line entry: `node dist/db/prepare.js [--seed]`.
const env = z.object({ OWNER_DATABASE_URL: z.url(), APP_DATABASE_URL: z.url() }).parse(process.env);

await migrate(env.OWNER_DATABASE_URL, [env.APP_DATABASE_URL]);
if (process.argv.includes('--seed')) await seed(env.OWNER_DATABASE_URL);
