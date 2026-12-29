import { expect, test } from '@playwright/test';
import { totp } from '../../api/test/totp.js';
import { enterPassword, expectNoOverflow, newCompany, setUpSecondStep } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterAll(() => company.remove());

test('una encargada protege su cuenta, sale y vuelve a entrar', async ({ page }) => {
  const { email, password } = company;
  await page.goto('/');
  await enterPassword(page, email, 'una-que-no-es');
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no coinciden.');
  await enterPassword(page, email, password);
  const uri = await setUpSecondStep(page, password);
  await expect(page.getByRole('heading', { name: 'Personal' })).toBeVisible();

  await page.getByRole('link', { name: 'Ajustes' }).click();
  await expect(page.getByText('Planta Inventada')).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await enterPassword(page, email, password);
  await expect(page.getByRole('heading', { name: 'Segundo paso' })).toBeVisible();
  await page.getByLabel('Código de 6 números').fill(totp(uri));
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
  await expectNoOverflow(page);
});
