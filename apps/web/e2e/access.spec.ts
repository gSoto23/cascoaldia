import { expect, test } from '@playwright/test';
import { readMail } from '../../api/test/mailbox.js';
import { totp } from '../../api/test/totp.js';
import { enterPassword, expectNoOverflow, newCompany, setUpSecondStep, watch } from './manager.js';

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
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();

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

test('una encargada olvida su contraseña y pone otra con el enlace del correo', async ({
  page,
}) => {
  const forgetful = await newCompany('Planta Olvidadiza');
  const problems = watch(page);
  try {
    await page.goto('/');
    await expectNoOverflow(page);
    await page.getByLabel('Contraseña').fill('visible');
    await page.getByRole('button', { name: 'Mostrar' }).click();
    await expect(page.getByLabel('Contraseña')).toHaveAttribute('type', 'text');

    await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
    await page.getByLabel('Correo').fill(forgetful.email);
    await page.getByRole('button', { name: 'Mandar el enlace' }).click();
    await expect(page.getByRole('heading', { name: 'Revisá tu correo' })).toBeVisible();
    await expectNoOverflow(page);

    const mailUrl = `http://127.0.0.1:${process.env.MAIL_PORT ?? ''}`;
    await expect.poll(() => readMail(mailUrl, forgetful.email)).toHaveLength(1);
    const [text = ''] = await readMail(mailUrl, forgetful.email);
    const link = /http\S+\/clave#\S+/.exec(text)?.[0] ?? '';
    await page.goto(link);
    const next = `nueva-${forgetful.password}`;
    await page.getByLabel('Contraseña nueva').fill(next);
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar la contraseña' }).click();
    await expect(page.getByRole('heading', { name: 'Contraseña guardada' })).toBeVisible();
    await page.getByRole('link', { name: 'Ir a la entrada' }).click();
    await enterPassword(page, forgetful.email, next);
    await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();

    await page.goto(link);
    await page.getByLabel('Contraseña nueva').fill(next);
    await page.getByRole('button', { name: 'Guardar la contraseña' }).click();
    await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
    expect(problems.filter((text) => !text.includes('400'))).toEqual([]);
  } finally {
    await forgetful.remove();
  }
});
