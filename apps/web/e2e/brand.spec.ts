import { expect, test } from '@playwright/test';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

test('una encargada pone el logo y el color de su empresa', async ({ page }) => {
  const problems = watch(page);
  const company = await newCompany('Planta Inventada');
  try {
    await page.goto(company.at('/ajustes/marca'));
    await enterPassword(page, company.email, company.password);
    // An invented logo, drawn here.
    const drawn = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [400, 120];
      const pen = canvas.getContext('2d');
      if (pen) pen.fillStyle = '#b3261e';
      pen?.fillRect(20, 20, 360, 80);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    await page.getByLabel('Agregar el logo').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(drawn, 'base64'),
    });
    await expect(page.getByRole('img', { name: 'Logo de tu empresa' })).toBeVisible();
    await page.getByLabel('Color de tu empresa').fill('#b3261e');
    await page.getByRole('button', { name: 'Guardar el color' }).click();
    await expect(page.getByText('Guardado.')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Quitar el logo' }).click();
    await expect(page.getByLabel('Agregar el logo')).toBeAttached();
    expect(problems).toEqual([]);
  } finally {
    await company.remove();
  }
});
