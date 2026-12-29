import { expect, test } from '@playwright/test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { createManager, plants } from '../../api/src/db/seed.js';
import { totp } from '../../api/test/totp.js';

const email = `${randomUUID()}@planta-ejemplo.test`;
const password = randomBytes(12).toString('hex');
const { DB_PORT = '', DB_OWNER_PASSWORD = '' } = process.env;
const owner = new pg.Client({
  connectionString: `postgres://casco_owner:${DB_OWNER_PASSWORD}@127.0.0.1:${DB_PORT}/casco`,
});

test.beforeAll(async () => {
  await owner.connect();
  // Repeated runs share one network address, and would add up to the sign-in limit.
  await owner.query('delete from auth.rate_limit');
  const companyId = plants[0].id;
  await createManager(drizzle(owner), { name: 'Persona Inventada', email, password, companyId });
});

test.afterAll(async () => {
  await owner.query('delete from auth.user where email = $1', [email]);
  await owner.end();
});

test('una encargada protege su cuenta, sale y vuelve a entrar', async ({ page }) => {
  const enter = async (withPassword: string) => {
    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Contraseña').fill(withPassword);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  };

  await page.goto('/');
  await enter('una-que-no-es');
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no coinciden.');
  await enter(password);

  await expect(page.getByRole('heading', { name: 'Protegé tu cuenta' })).toBeVisible();
  await page.getByLabel('Confirmá tu contraseña').fill(password);
  await page.getByRole('button', { name: 'Empezar' }).click();

  await expect(page.getByAltText('Código QR para tu aplicación de códigos')).toBeVisible();
  const uri = await page.getByRole('link', { name: 'Abrir mi aplicación' }).getAttribute('href');
  await page.getByLabel('Código de 6 números').fill(totp(uri ?? ''));
  await page.getByRole('button', { name: 'Confirmar' }).click();

  await expect(page.getByRole('heading', { name: 'Guardá estos códigos' })).toBeVisible();
  await page.getByRole('button', { name: 'Ya los guardé' }).click();
  await expect(page.getByRole('heading', { name: 'Planta Ejemplo' })).toBeVisible();

  await page.getByRole('button', { name: 'Salir' }).click();
  await enter(password);
  await expect(page.getByRole('heading', { name: 'Segundo paso' })).toBeVisible();
  await page.getByLabel('Código de 6 números').fill(totp(uri ?? ''));
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Planta Ejemplo' })).toBeVisible();

  // Nothing may push the page sideways on a phone.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
