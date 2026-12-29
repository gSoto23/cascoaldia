import { expect, test } from '@playwright/test';

const screens = [
  { width: 360, height: 640 },
  { width: 390, height: 664 },
  { width: 1280, height: 640 },
  { width: 1440, height: 900 },
];

for (const viewport of screens) {
  test(`the entrance fits in ${viewport.width}x${viewport.height}, also with an error`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const extra = () =>
      page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    await page.route('**/api/auth/sign-in/email', (route) =>
      route.fulfill({ status: 401, json: { code: 'INVALID_EMAIL_OR_PASSWORD' } }),
    );
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
    expect(await extra()).toBeLessThanOrEqual(0);

    await page.getByLabel('Correo').fill('nadie@planta-ejemplo.test');
    await page.getByLabel('Contraseña').fill('una clave inventada');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByText('El correo o la contraseña no coinciden.')).toBeVisible();
    expect(await extra()).toBeLessThanOrEqual(0);
  });
}
