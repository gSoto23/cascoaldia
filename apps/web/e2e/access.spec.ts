import { expect, test } from '@playwright/test';
import { totp } from '../../api/test/totp.js';
import { enterPassword, expectNoOverflow, newCompany, setUpSecondStep } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterAll(() => company.remove());

test('una encargada entra, enciende el segundo paso y lo apaga', async ({ page }) => {
  const { email, password } = company;
  const settings = page.getByRole('heading', { name: 'Ajustes' });
  await page.goto('/');
  await enterPassword(page, email, 'una-que-no-es');
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no coinciden.');
  await enterPassword(page, email, password);
  await expect(page.getByRole('heading', { name: 'Personal' })).toBeVisible();

  await page.getByRole('link', { name: 'Ajustes' }).click();
  await expect(page.getByText('Planta Inventada')).toBeVisible();
  const uri = await setUpSecondStep(page, password);
  await expect(page.getByText('Segundo paso: encendido')).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await enterPassword(page, email, password);
  await expect(page.getByRole('heading', { name: 'Segundo paso' })).toBeVisible();
  await page.getByLabel('Código de 6 números').fill(totp(uri));
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(settings).toBeVisible();
  await expectNoOverflow(page);

  await page.getByRole('link', { name: 'Apagarlo' }).click();
  await page.getByLabel('Confirmá tu contraseña').fill(password);
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Apagar' }).click();
  await expect(page.getByText('Segundo paso: apagado')).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await enterPassword(page, email, password);
  await expect(settings).toBeVisible();
});
