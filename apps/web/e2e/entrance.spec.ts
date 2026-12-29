import { expect, test } from '@playwright/test';
import { expectNoOverflow, watch } from './manager.js';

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

test('the terms and the privacy policy open from the footer without an account', async ({
  page,
}) => {
  const problems = watch(page);
  const title = (name: string) => page.getByRole('heading', { level: 1, name });
  await page.goto('/terminos');
  await expect(title('Términos y condiciones')).toBeVisible();
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', { name: 'WhatsApp +506 7046-5000' })).toHaveAttribute(
    'href',
    'https://wa.me/50670465000',
  );
  await expectNoOverflow(page);
  await footer.getByRole('link', { name: 'Privacidad' }).click();
  await expect(title('Privacidad')).toBeVisible();
  await expect(page.getByText('Borrador en revisión legal.')).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(title('Términos y condiciones')).toBeVisible();
  await page.goto('/');
  await footer.getByRole('link', { name: 'Términos' }).click();
  await expect(title('Términos y condiciones')).toBeVisible();
  expect(problems).toEqual([]);
});
