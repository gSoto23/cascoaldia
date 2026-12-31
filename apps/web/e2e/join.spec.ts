import { expect, test } from '@playwright/test';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

test('una persona escanea el afiche, la aprueban y crea su PIN', async ({
  page,
  browser,
  contextOptions,
}) => {
  const problems = watch(page);
  await company.person('Ana Mora', {});
  const context = await browser.newContext(contextOptions);
  const phone = await context.newPage();
  const heading = (name: string) => phone.getByRole('heading', { name, exact: true });

  const code = await test.step('pide su acceso, una cosa a la vez', async () => {
    await phone.goto(company.at('/perfil'));
    await expect(phone.getByLabel('Cédula')).toBeVisible();
    await expect(phone.getByLabel('PIN')).toBeHidden();
    await expectNoOverflow(phone);
    await phone.getByLabel('Cédula').fill('1-9999-0777');
    await phone.getByRole('button', { name: 'Seguir' }).click();
    await expect(heading('Poné tu PIN')).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'No tengo PIN' }).click();
    await phone.getByLabel('Tu nombre completo').fill('Luis Araya');
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Pedir mi acceso' }).click();
    await expect(heading('Mostrá este código')).toBeVisible();
    await expectNoOverflow(phone);
    return phone.locator('.join-code').innerText();
  });

  await test.step('la encargada compara el código y la aprueba', async () => {
    await page.goto(company.at('/'));
    await enterPassword(page, company.email, company.password);
    await page.getByRole('link', { name: 'Quieren unirse 1' }).click();
    const join = page.getByRole('article', { name: 'Luis Araya' });
    await expect(join.getByText(code)).toBeVisible();
    await expectNoOverflow(page);
    await join.getByLabel('Puesto').selectOption({ label: 'Bodega' });
    await join.getByRole('button', { name: 'Aprobar', exact: true }).click();
    await expect(page.getByText('ya puede crear su PIN en su celular')).toBeVisible();
    await expect(page.getByText('Nadie por aprobar')).toBeVisible();
    await expectNoOverflow(page);
  });

  await test.step('su celular se entera solo, y desde ahí le basta el PIN', async () => {
    await expect(heading('¡Listo, Luis!')).toBeVisible({ timeout: 10_000 });
    await phone.getByLabel('PIN nuevo').fill('2580');
    await phone.getByLabel('Repetilo').fill('2580');
    await phone.getByRole('button', { name: 'Crear mi PIN' }).click();
    await expect(heading('Antes de empezar')).toBeVisible();
    // As when the 90 days are over.
    await phone.evaluate(() => {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('worker-token')) localStorage.removeItem(key);
      }
    });
    await phone.reload();
    await expect(phone.getByLabel('Cédula')).toBeHidden();
    await phone.getByLabel('PIN').fill('2580');
    await phone.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(heading('Antes de empezar')).toBeVisible();
  });
  await context.close();
  expect(problems).toEqual([]);
});
