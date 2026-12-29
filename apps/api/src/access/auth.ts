import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { twoFactor } from 'better-auth/plugins/two-factor';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Env } from '../env.js';
import * as schema from './schema.js';

const HOUR = 60 * 60;

/** Requests that prove a second step: a code, a backup code, or an outside account. */
const secondStepPaths = new Set([
  '/two-factor/verify-totp',
  '/two-factor/verify-backup-code',
  '/callback/:id',
]);

export function createAuth(env: Env, db: NodePgDatabase) {
  return betterAuth({
    appName: 'Casco al Día',
    baseURL: env.APP_URL,
    secret: env.AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    advanced: { database: { generateId: 'uuid' } },

    // Accounts are created for people, never by them.
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    socialProviders: {
      ...(env.GOOGLE_CLIENT_ID && {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          disableSignUp: true,
        },
      }),
      ...(env.MICROSOFT_CLIENT_ID && {
        microsoft: {
          clientId: env.MICROSOFT_CLIENT_ID,
          clientSecret: env.MICROSOFT_CLIENT_SECRET,
          disableSignUp: true,
          disableProfilePhoto: true,
          disableDefaultScope: true,
          scope: ['openid', 'profile', 'email'],
        },
      }),
    },
    account: {
      encryptOAuthTokens: true,
      // Nobody is trusted by name: an outside account joins an existing user only when the
      // provider says the email is verified. Any Microsoft tenant can claim any email.
      accountLinking: { enabled: true, trustedProviders: [] },
    },

    session: {
      expiresIn: 12 * HOUR,
      updateAge: HOUR,
      additionalFields: {
        secondStep: { type: 'boolean', required: false, defaultValue: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // eslint-disable-next-line @typescript-eslint/require-await -- the type asks for a promise
          before: async (session, context) => ({
            data: { ...session, secondStep: secondStepPaths.has(context?.path ?? '') },
          }),
        },
      },
    },
    plugins: [twoFactor()],
    // The second step is mandatory, so nobody can turn it off.
    disabledPaths: ['/two-factor/disable'],

    rateLimit: {
      enabled: true,
      storage: 'database',
      // Per network address, which a whole office shares. Wrong codes also lock the account.
      customRules: {
        '/sign-in/email': { window: 300, max: 10 },
        '/two-factor/*': { window: 60, max: 20 },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
