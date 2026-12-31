import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

test('una encargada descarga la copia de toda la cuenta', async ({ page }) => {
  const company = await newCompany('Planta Inventada');
  const problems = watch(page);
  await company.person('Ana Mora', {});
  await page.goto(company.at('/ajustes/copia'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('heading', { name: 'Copia de todos los datos' })).toBeVisible();
  await expect(page.getByText('Todavía nadie.')).toBeVisible();
  await expectNoOverflow(page);

  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Descargar la copia' }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toMatch(/^copia-planta-inventada-[\d-]+\.zip$/);
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  expect(bytes.includes('datos/Usuarios.xlsx')).toBe(true);
  // Who took it stays written.
  await expect(page.getByText('Todavía nadie.')).toBeHidden({ timeout: 10_000 });
  await expectNoOverflow(page);
  expect(problems).toEqual([]);
  await company.remove();
});
