import { parseArgs } from 'node:util';
import { z } from 'zod';
import { describeError } from './errors.js';
import { migrate } from './migrate.js';
import { addAdministrator, seed } from './seed.js';

// Command line entry: `node dist/db/prepare.js [--seed] [--administrator <email> --name <name>]`.
const { values: asked } = parseArgs({
  options: {
    seed: { type: 'boolean' },
    administrator: { type: 'string' },
    name: { type: 'string', default: 'Administración' },
  },
});
const env = z
  .object({
    OWNER_DATABASE_URL: z.url(),
    APP_DATABASE_URL: z.url(),
    AUTH_DATABASE_URL: z.url(),
    ADMIN_DATABASE_URL: z.url(),
  })
  .parse(process.env);

// What it says ends in the records of whoever publishes, which anyone can read.
try {
  await migrate(env.OWNER_DATABASE_URL, [
    env.APP_DATABASE_URL,
    env.AUTH_DATABASE_URL,
    env.ADMIN_DATABASE_URL,
  ]);
  if (asked.administrator) {
    // Without a password: that person asks for the link in the entrance.
    const email = z.email().parse(asked.administrator.toLowerCase());
    await addAdministrator(env.OWNER_DATABASE_URL, { name: asked.name, email });
  }
  if (asked.seed) {
    const { SEED_PASSWORD } = z.object({ SEED_PASSWORD: z.string().min(12) }).parse(process.env);
    await seed(env.OWNER_DATABASE_URL, SEED_PASSWORD);
  }
} catch (error) {
  console.error(describeError(error));
  process.exitCode = 1;
}
