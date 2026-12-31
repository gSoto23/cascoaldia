import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, inject, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createManager, plants, seed } from '../src/db/seed.js';
import { Browser, testEnv } from './browser.js';
import { readMail } from './mailbox.js';
import { totp } from './totp.js';

const password = randomBytes(12).toString('hex');
const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;
let origin: string;

/** At the address of the first plant, unless it says otherwise. */
const newBrowser = ({ slug = plants[0].slug, ip }: { slug?: string; ip?: string } = {}) =>
  new Browser(origin, password, slug, ip);

const signedOut = { status: 401, body: { code: 'SIGN_IN_REQUIRED' } };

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
  app = await createApp(testEnv());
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
    expect(await newBrowser().me()).toEqual(signedOut);
  });

  test('with a password, each manager sees their own company', async () => {
    for (const plant of plants) {
      const email = await newManager(plant.id);
      const browser = newBrowser({ slug: plant.slug });
      expect((await browser.signIn(email)).status).toBe(200);
      const body = {
        name: 'Persona Inventada',
        email,
        company: { id: plant.id, name: plant.name },
        role: 'safety',
        administrator: false,
      };
      expect(await browser.me()).toEqual({
        status: 200,
        body: { ...body, secondStep: false },
      });
      await browser.enroll();
      expect(await browser.me()).toEqual({ status: 200, body: { ...body, secondStep: true } });
    }
  });

  test('starting to turn it on, without a code, changes nothing', async () => {
    const email = await newManager(plants[0].id);
    const browser = newBrowser();
    await browser.signIn(email);
    await browser.send('/api/auth/two-factor/enable', { password });
    expect((await browser.me()).status).toBe(200);
    const next = newBrowser();
    await next.signIn(email);
    expect((await next.me()).status).toBe(200);
  });

  test('once it is on, the next sign-in asks for a code, and a wrong one does not open', async () => {
    const email = await newManager(plants[0].id);
    const first = newBrowser();
    await first.signIn(email);
    const { totpURI } = await first.enroll();

    const second = newBrowser();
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
    const first = newBrowser();
    await first.signIn(email);
    const [code] = (await first.enroll()).backupCodes;

    const second = newBrowser();
    await second.signIn(email);
    await second.send('/api/auth/two-factor/verify-backup-code', { code });
    expect((await second.me()).status).toBe(200);

    const third = newBrowser();
    await third.signIn(email);
    await third.send('/api/auth/two-factor/verify-backup-code', { code });
    expect(await third.me()).toEqual(signedOut);
  });

  test('turning it on closes the sessions that skipped it, and they cannot fake it', async () => {
    const email = await newManager(plants[0].id);
    const before = newBrowser();
    await before.signIn(email);
    const browser = newBrowser();
    await browser.signIn(email);
    await browser.enroll();
    await before.send('/api/auth/update-session', { secondStep: true });
    expect(await before.me()).toEqual(signedOut);
    // Not even with the password it can turn it off.
    const off = await before.send('/api/auth/two-factor/disable', { password });
    expect(off.status).toBe(401);
    expect((await browser.me()).body).toMatchObject({ secondStep: true });
  });

  test('turning it off takes the password, and then the password is enough', async () => {
    const email = await newManager(plants[0].id);
    const browser = newBrowser();
    await browser.signIn(email);
    await browser.enroll();
    const turnOff = async (attempt: string) =>
      (await browser.send('/api/auth/two-factor/disable', { password: attempt })).status;
    expect(await turnOff('wrong-password')).toBe(400);
    expect((await browser.me()).body).toMatchObject({ secondStep: true });
    expect(await turnOff(password)).toBe(200);
    expect((await browser.me()).body).toMatchObject({ secondStep: false });

    const next = newBrowser();
    await next.signIn(email);
    expect((await next.me()).status).toBe(200);
  });

  test('a person without a company sees nothing', async () => {
    const browser = newBrowser({ slug: '' });
    await browser.signIn(await newManager());
    expect(await browser.me()).toEqual({ status: 403, body: { code: 'COMPANY_REQUIRED' } });
  });

  test('nobody can create their own account', async () => {
    const response = await newBrowser().send('/api/auth/sign-up/email', {
      name: 'Persona Inventada',
      email: 'nueva@planta-ejemplo.test',
      password,
    });
    expect(response.status).toBe(400);
  });

  test('a stranger cannot fill the memory of the server', async () => {
    const stranger = newBrowser();
    const email = `${'a'.repeat(100_000)}@planta-ejemplo.test`;
    expect((await stranger.signIn(email)).status).toBe(413);
  });

  test('guessing passwords is cut off', async () => {
    const email = await newManager(plants[0].id);
    const browser = newBrowser();
    for (let i = 0; i < 10; i++) {
      expect((await browser.signIn(email, 'wrong-password')).status).toBe(401);
    }
    expect((await browser.signIn(email)).status).toBe(429);
  });

  test('several people can enter at once from the same office', async () => {
    const office = '172.16.0.1';
    const people = Array.from({ length: 4 }, () => newBrowser({ ip: office }));
    for (const browser of people) {
      await browser.signIn(await newManager(plants[0].id));
      await browser.enroll();
    }
    for (const browser of people) expect((await browser.me()).status).toBe(200);
  });

  test('closing the other sessions cuts them at once', async () => {
    const email = await newManager(plants[0].id);
    const phone = newBrowser();
    await phone.signIn(email);
    const { totpURI } = await phone.enroll();
    const computer = newBrowser();
    await computer.signIn(email);
    await computer.send('/api/auth/two-factor/verify-totp', { code: totp(totpURI) });
    expect((await computer.me()).status).toBe(200);

    await phone.send('/api/auth/revoke-other-sessions', {});
    expect(await computer.me()).toEqual(signedOut);
    expect((await phone.me()).status).toBe(200);
  });
});

describe('forgotten password', () => {
  const ask = (browser: Browser, email: string) =>
    browser.send('/api/auth/request-password-reset', { email });
  const reset = (token: string, newPassword: string) =>
    newBrowser().send('/api/auth/reset-password', { token, newPassword });
  /** The secret of the link that arrived. */
  async function receive(email: string): Promise<string> {
    const [text] = await vi.waitFor(async () => {
      const mails = await readMail(inject('mailUrl'), email);
      expect(mails).toHaveLength(1);
      return mails;
    }, 5000);
    const [, token = ''] =
      /http:\/\/radarepp\.test\/planta-ejemplo\/clave#(\S+)/.exec(text ?? '') ?? [];
    expect(token).not.toBe('');
    return token;
  }

  test('the link sets another password once, and closes every open session', async () => {
    const email = await newManager(plants[0].id);
    const open = newBrowser();
    await open.signIn(email);
    expect((await ask(newBrowser(), email)).status).toBe(200);
    const token = await receive(email);
    const next = randomBytes(12).toString('hex');

    expect((await reset(token, 'corta')).status).toBe(400);
    expect((await reset(token, next)).status).toBe(200);
    expect((await reset(token, next)).status).toBe(400);
    expect(await open.me()).toEqual(signedOut);
    expect((await newBrowser().signIn(email)).status).toBe(401);
    const browser = newBrowser();
    await browser.signIn(email, next);
    expect((await browser.me()).status).toBe(200);
  });

  test('it does not skip the second step', async () => {
    const email = await newManager(plants[0].id);
    const first = newBrowser();
    await first.signIn(email);
    await first.enroll();
    await ask(newBrowser(), email);
    const next = randomBytes(12).toString('hex');
    await reset(await receive(email), next);
    const browser = newBrowser();
    expect(await (await browser.signIn(email, next)).json()).toMatchObject({
      twoFactorRedirect: true,
    });
    expect(await browser.me()).toEqual(signedOut);
  });

  test('an expired link does not work, and the database never holds the secret', async () => {
    const email = await newManager(plants[0].id);
    await ask(newBrowser(), email);
    const token = await receive(email);
    const { rows } = await owner.query('select identifier from auth.verification');
    expect(JSON.stringify(rows)).not.toContain(token);
    await owner.query(
      `update auth.verification set expires_at = now() - interval '1 minute'
       where value = (select id::text from auth.user where email = $1)`,
      [email],
    );
    expect((await reset(token, randomBytes(12).toString('hex'))).status).toBe(400);
  });

  test('an unknown email gets the same answer and no mail', async () => {
    const known = await ask(newBrowser(), await newManager(plants[0].id));
    const unknown = `${randomUUID()}@planta-ejemplo.test`;
    const answer = await ask(newBrowser(), unknown);
    expect([answer.status, await answer.json()]).toEqual([known.status, await known.json()]);
    expect(await readMail(inject('mailUrl'), unknown)).toEqual([]);
  });

  test('asking again and again is cut off', async () => {
    const browser = newBrowser();
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await ask(browser, `${randomUUID()}@planta-ejemplo.test`)).status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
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

    const browser = newBrowser();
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
