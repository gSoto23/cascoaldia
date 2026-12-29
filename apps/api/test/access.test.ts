import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, inject, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createManager, plants, seed } from '../src/db/seed.js';
import { totp } from './totp.js';

const APP_URL = 'http://casco.test';
const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
const realFetch = globalThis.fetch;
let app: NestExpressApplication;
let origin: string;
let address = 0;

/** A browser: keeps its cookies and has its own network address. */
class Browser {
  private readonly cookies = new Map<string, string>();

  constructor(private readonly ip = `10.0.0.${++address}`) {}

  async send(path: string, body?: unknown): Promise<Response> {
    const response = await realFetch(origin + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'manual',
      headers: {
        origin: APP_URL,
        'x-forwarded-for': this.ip,
        cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
      if (value && !/max-age=0/i.test(cookie)) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    return response;
  }

  signIn(email: string, withPassword = password): Promise<Response> {
    return this.send('/api/auth/sign-in/email', { email, password: withPassword });
  }

  async enroll(): Promise<{ totpURI: string; backupCodes: string[] }> {
    const response = await this.send('/api/auth/two-factor/enable', { password });
    const setup = (await response.json()) as { totpURI: string; backupCodes: string[] };
    await this.send('/api/auth/two-factor/verify-totp', { code: totp(setup.totpURI) });
    return setup;
  }

  async me(): Promise<{ status: number; body: unknown }> {
    const response = await this.send('/api/me');
    return { status: response.status, body: await response.json() };
  }
}

const signedOut = { status: 401, body: { code: 'SIGN_IN_REQUIRED' } };
const halfway = { status: 403, body: { code: 'SECOND_STEP_REQUIRED' } };

async function newManager(companyId?: string): Promise<string> {
  const email = `${randomUUID()}@planta-ejemplo.test`;
  await createManager(drizzle(owner), {
    name: 'Persona Inventada',
    email,
    password,
    ...(companyId ? { companyId } : {}),
  });
  return email;
}

beforeAll(async () => {
  await owner.connect();
  await seed(inject('ownerUrl'), password);
  app = await createApp({
    APP_URL,
    APP_DATABASE_URL: inject('appUrl'),
    AUTH_DATABASE_URL: inject('authUrl'),
    AUTH_SECRET: randomBytes(24).toString('hex'),
    GOOGLE_CLIENT_ID: 'google-test',
    GOOGLE_CLIENT_SECRET: 'not-a-secret',
    MICROSOFT_CLIENT_ID: 'microsoft-test',
    MICROSOFT_CLIENT_SECRET: 'not-a-secret',
  });
  await app.listen(0, '127.0.0.1');
  origin = await app.getUrl();
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

afterEach(() => vi.unstubAllGlobals());

describe('password and second step', () => {
  test('nothing opens without a session', async () => {
    expect(await new Browser().me()).toEqual(signedOut);
  });

  test('a password alone is not enough', async () => {
    const browser = new Browser();
    expect((await browser.signIn(await newManager(plants[0].id))).status).toBe(200);
    expect(await browser.me()).toEqual(halfway);
  });

  test('after the second step, each manager sees their own company', async () => {
    for (const plant of plants) {
      const email = await newManager(plant.id);
      const browser = new Browser();
      await browser.signIn(email);
      await browser.enroll();
      expect(await browser.me()).toEqual({
        status: 200,
        body: { name: 'Persona Inventada', email, company: { name: plant.name } },
      });
    }
  });

  test('the next sign-in asks for a code, and a wrong one does not open', async () => {
    const email = await newManager(plants[0].id);
    const first = new Browser();
    await first.signIn(email);
    const { totpURI } = await first.enroll();

    const second = new Browser();
    expect(await (await second.signIn(email)).json()).toMatchObject({ twoFactorRedirect: true });
    expect(await second.me()).toEqual(signedOut);

    const real = totp(totpURI);
    const wrong = real === '000000' ? '000001' : '000000';
    expect((await second.send('/api/auth/two-factor/verify-totp', { code: wrong })).status).toBe(
      401,
    );
    expect(await second.me()).toEqual(signedOut);

    await second.send('/api/auth/two-factor/verify-totp', { code: totp(totpURI) });
    expect((await second.me()).status).toBe(200);
  });

  test('a backup code works once', async () => {
    const email = await newManager(plants[0].id);
    const first = new Browser();
    await first.signIn(email);
    const [code] = (await first.enroll()).backupCodes;

    const second = new Browser();
    await second.signIn(email);
    await second.send('/api/auth/two-factor/verify-backup-code', { code });
    expect((await second.me()).status).toBe(200);

    const third = new Browser();
    await third.signIn(email);
    await third.send('/api/auth/two-factor/verify-backup-code', { code });
    expect(await third.me()).toEqual(signedOut);
  });

  test('the second step cannot be turned off or faked', async () => {
    const browser = new Browser();
    await browser.signIn(await newManager(plants[0].id));
    await browser.send('/api/auth/update-session', { secondStep: true });
    expect(await browser.me()).toEqual(halfway);

    await browser.enroll();
    expect((await browser.send('/api/auth/two-factor/disable', { password })).status).toBe(404);
  });

  test('a person without a company sees nothing', async () => {
    const browser = new Browser();
    await browser.signIn(await newManager());
    await browser.enroll();
    expect(await browser.me()).toEqual({ status: 403, body: { code: 'COMPANY_REQUIRED' } });
  });

  test('nobody can create their own account', async () => {
    const response = await new Browser().send('/api/auth/sign-up/email', {
      name: 'Persona Inventada',
      email: 'nueva@planta-ejemplo.test',
      password,
    });
    expect(response.status).toBe(400);
  });

  test('guessing passwords is cut off', async () => {
    const email = await newManager(plants[0].id);
    const browser = new Browser();
    for (let i = 0; i < 10; i++) {
      expect((await browser.signIn(email, 'wrong-password')).status).toBe(401);
    }
    expect((await browser.signIn(email)).status).toBe(429);
  });

  test('several people can enter at once from the same office', async () => {
    const office = '10.1.0.1';
    const people = Array.from({ length: 4 }, () => new Browser(office));
    for (const browser of people) {
      await browser.signIn(await newManager(plants[0].id));
      await browser.enroll();
    }
    for (const browser of people) expect((await browser.me()).status).toBe(200);
  });

  test('closing the other sessions cuts them at once', async () => {
    const email = await newManager(plants[0].id);
    const phone = new Browser();
    await phone.signIn(email);
    const { totpURI } = await phone.enroll();
    const computer = new Browser();
    await computer.signIn(email);
    await computer.send('/api/auth/two-factor/verify-totp', { code: totp(totpURI) });
    expect((await computer.me()).status).toBe(200);

    await phone.send('/api/auth/revoke-other-sessions', {});
    expect(await computer.me()).toEqual(signedOut);
    expect((await phone.me()).status).toBe(200);
  });
});

describe('Google and Microsoft', () => {
  /** Plays the provider: the whole trip is real except its answer. */
  async function enterWith(provider: 'google' | 'microsoft', claims: Record<string, unknown>) {
    const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const idToken = `${part({ alg: 'RS256' })}.${part({ iat: now, exp: now + 600, ...claims })}.x`;
    vi.stubGlobal('fetch', (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (!url.pathname.endsWith('/token')) throw new Error(`Unexpected request to ${url.href}`);
      return Promise.resolve(
        Response.json({ access_token: 'x', id_token: idToken, token_type: 'Bearer' }),
      );
    });

    const browser = new Browser();
    const start = await browser.send('/api/auth/sign-in/social', {
      provider,
      callbackURL: '/',
      errorCallbackURL: '/',
    });
    const { url } = (await start.json()) as { url: string };
    const state = new URL(url).searchParams.get('state') ?? '';
    const back = await browser.send(
      `/api/auth/callback/${provider}?code=x&state=${encodeURIComponent(state)}`,
    );
    return { browser, provider: new URL(url).host, location: back.headers.get('location') };
  }

  test('a verified Google email enters without another step', async () => {
    const email = await newManager(plants[0].id);
    const { browser, provider } = await enterWith('google', {
      sub: randomUUID(),
      email,
      email_verified: true,
      name: 'Persona Inventada',
    });
    expect(provider).toBe('accounts.google.com');
    expect((await browser.me()).status).toBe(200);
  });

  test('a Google account nobody registered does not enter', async () => {
    const { browser, location } = await enterWith('google', {
      sub: randomUUID(),
      email: 'desconocida@planta-ejemplo.test',
      email_verified: true,
      name: 'Persona Inventada',
    });
    expect(location).toContain('error=signup_disabled');
    expect(await browser.me()).toEqual(signedOut);
  });

  test('a Microsoft email enters only when Microsoft verified it', async () => {
    const email = await newManager(plants[0].id);
    const claims = { oid: randomUUID(), sub: randomUUID(), email, name: 'Persona Inventada' };

    // Any Microsoft tenant can write this email on one of its accounts.
    const claimed = await enterWith('microsoft', claims);
    expect(claimed.provider).toBe('login.microsoftonline.com');
    expect(claimed.location).toContain('error=account_not_linked');
    expect(await claimed.browser.me()).toEqual(signedOut);

    const verified = await enterWith('microsoft', { ...claims, verified_primary_email: [email] });
    expect((await verified.browser.me()).status).toBe(200);
  });
});
