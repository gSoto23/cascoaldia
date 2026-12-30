import { betterAuth } from 'better-auth';
import { APIError, BASE_ERROR_CODES } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { twoFactor } from 'better-auth/plugins/two-factor';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Logger } from '@nestjs/common';
import type { Env } from '../env.js';
import type { Mail, MailService } from '../mail.service.js';
import { accountOf, addressOf, slugAt } from './accounts.js';
import * as schema from './schema.js';

const HOUR = 60 * 60;

/** Requests that prove a second step: a code, a backup code, or an outside account. */
const secondStepPaths = new Set([
  '/two-factor/verify-totp',
  '/two-factor/verify-backup-code',
  '/callback/:id',
]);

export function createAuth(env: Env, db: NodePgDatabase, mail: MailService) {
  const { host, protocol } = new URL(env.APP_URL);
  return betterAuth({
    appName: 'RadarEPP',
    // Each company enters at its own address, and an outside account comes back to it.
    baseURL: {
      allowedHosts: [host, `*.${host}`],
      protocol: protocol === 'https:' ? 'https' : 'http',
      fallback: env.APP_URL,
    },
    secret: env.AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    advanced: { database: { generateId: 'uuid' }, trustedProxyHeaders: false },

    // Accounts are created for people, never by them.
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      resetPasswordTokenExpiresIn: HOUR,
      revokeSessionsOnPasswordReset: true,
      // eslint-disable-next-line @typescript-eslint/require-await -- the type asks for a promise
      sendResetPassword: async ({ user, token }) => {
        // The link goes to the address of that person, wherever it was asked for.
        const send = async () => {
          const account = await accountOf(db, user.id);
          const address = account ? addressOf(env.APP_URL, account.slug) : env.APP_URL;
          await mail.send(resetMail(address, user, token));
        };
        // Nobody waits for it: a slower answer would tell that the account exists.
        send().catch((error: unknown) => {
          new Logger('Mail').error(error);
        });
      },
    },
    // The database keeps only the fingerprint of the link.
    verification: { storeIdentifier: 'hashed' },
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
          before: async (session, context) => {
            const here = slugAt(env.APP_URL, context?.headers?.get('host') ?? '');
            if (here !== undefined && here !== (await accountOf(db, session.userId))?.slug) {
              // The same answer as a wrong password: it does not tell that the person exists.
              throw APIError.from('UNAUTHORIZED', BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD);
            }
            return { data: { ...session, secondStep: secondStepPaths.has(context?.path ?? '') } };
          },
        },
      },
    },
    plugins: [twoFactor()],

    rateLimit: {
      enabled: true,
      storage: 'database',
      // Per network address, which a whole office shares. Wrong codes also lock the account.
      customRules: {
        '/sign-in/email': { window: 300, max: 10 },
        '/request-password-reset': { window: 300, max: 5 },
        '/two-factor/*': { window: 60, max: 20 },
      },
    },
  });
}

/** The token goes after the `#`, so it stays out of the server's records. */
export const passwordAddress = (url: string, token: string) => `${url}/clave#${token}`;

const resetMail = (url: string, user: { email: string; name: string }, token: string): Mail => ({
  to: user.email,
  subject: 'Poné una contraseña nueva en RadarEPP',
  text: `Hola, ${user.name}:

Abrí este enlace para poner una contraseña nueva. Sirve por una hora y una sola vez:

${passwordAddress(url, token)}

Si no lo pediste, no hagás nada: tu contraseña sigue igual.

RadarEPP
`,
});

export type Auth = ReturnType<typeof createAuth>;
