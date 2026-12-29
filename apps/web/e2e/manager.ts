import type { Requirement } from '@casco/schema';
import { expect, type Page } from '@playwright/test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { createManager } from '../../api/src/db/seed.js';
import { totp } from '../../api/test/totp.js';

/** An invented company of its own for each journey, deleted at the end. */
export async function newCompany(name: string) {
  const { DB_PORT = '', DB_OWNER_PASSWORD = '' } = process.env;
  const owner = new pg.Client({
    connectionString: `postgres://casco_owner:${DB_OWNER_PASSWORD}@127.0.0.1:${DB_PORT}/casco`,
  });
  await owner.connect();
  // Repeated runs share one network address, and would add up to the sign-in limit.
  await owner.query('delete from auth.rate_limit');
  const companyId = randomUUID();
  const email = `${companyId}@planta-ejemplo.test`;
  const password = randomBytes(12).toString('hex');
  await owner.query('insert into companies (id, name) values ($1, $2)', [companyId, name]);
  await createManager(drizzle(owner), { name: 'Karla Méndez', email, password, companyId });

  return {
    email,
    password,
    /** Time goes by for a document that was already approved. */
    async expire(kind: Requirement) {
      await owner.query(
        `update contractor_documents set expires_on = current_date - 5
         where company_id = $1 and kind = $2 and status = 'approved'`,
        [companyId, kind],
      );
    },
    async remove() {
      await owner.query('delete from companies where id = $1', [companyId]);
      await owner.query('delete from auth.user where email = $1', [email]);
      await owner.end();
    },
  };
}

export async function enterPassword(page: Page, email: string, password: string) {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

/** Turns on the second step from the settings, and returns the address of the codes. */
export async function setUpSecondStep(page: Page, password: string): Promise<string> {
  await page.getByRole('link', { name: 'Encenderlo' }).click();
  await expect(page.getByRole('heading', { name: 'Protegé tu cuenta' })).toBeVisible();
  await expectNoOverflow(page);
  await page.getByLabel('Confirmá tu contraseña').fill(password);
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.getByAltText('Código QR para tu aplicación de códigos')).toBeVisible();
  const uri = await page.getByRole('link', { name: 'Abrir mi aplicación' }).getAttribute('href');
  await page.getByLabel('Código de 6 números').fill(totp(uri ?? ''));
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByRole('heading', { name: 'Guardá estos códigos' })).toBeVisible();
  await page.getByRole('button', { name: 'Ya los guardé' }).click();
  return uri ?? '';
}

/** Nothing may push the page sideways on a phone. */
export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Collects what the browser complains about. */
export function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (
      // Before signing in, the server refuses on purpose.
      message.type() === 'error' &&
      !/40[13]/.test(message.text())
    )
      problems.push(message.text());
  });
  return problems;
}

export async function sign(page: Page) {
  const space = page.getByLabel('Espacio para firmar');
  await space.scrollIntoViewIfNeeded();
  const box = await space.boundingBox();
  if (!box) throw new Error('There is nowhere to sign');
  const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
  await page.mouse.move(...at(0.15, 0.7));
  await page.mouse.down();
  for (const [x, y] of [
    [0.3, 0.2],
    [0.4, 0.8],
    [0.6, 0.3],
    [0.85, 0.6],
  ] as const) {
    await page.mouse.move(...at(x, y), { steps: 5 });
  }
  await page.mouse.up();
}
