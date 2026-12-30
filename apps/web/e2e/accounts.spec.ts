import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { enterPassword, expectNoOverflow, newCompany, sign, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;
let other: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  company = await newCompany('Planta Inventada');
  other = await newCompany('Planta Vecina');
});

test.afterAll(async () => {
  await company.remove();
  await other.remove();
});

test('cada cuenta entra solo por su dirección', async ({ page }) => {
  await page.goto(other.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no coinciden.');
  await expectNoOverflow(page);

  await page.goto('/');
  await enterPassword(page, company.email, company.password);
  await expect(
    page.getByRole('heading', { name: 'Tu cuenta tiene su propia dirección' }),
  ).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole('link', { name: /^Ir a / }).click();
  await expect(page).toHaveURL(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
});

test('una cuenta decide quién entra y qué puede hacer', async ({ page }) => {
  const problems = watch(page);
  await page.goto(company.at('/ajustes/administradores'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByText('Karla Méndez (vos)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quitar a Karla Méndez' })).toBeHidden();

  const email = `${randomUUID()}@planta-ejemplo.test`;
  await page.getByLabel('Nombre completo').fill('Marco Solano');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Bodega').check();
  await page.getByRole('button', { name: 'Invitar' }).click();
  await expect(page.getByText(`Le mandamos la invitación a ${email}.`)).toBeVisible();
  await expectNoOverflow(page);

  await page.getByRole('button', { name: 'Cambiar a Marco Solano a Salud ocupacional' }).click();
  await expect(page.getByText('Marco Solano ahora es de Salud ocupacional.')).toBeVisible();
  await page.getByRole('button', { name: 'Quitar a Marco Solano' }).click();
  await page.getByRole('button', { name: 'Quitar el acceso' }).click();
  await expect(page.getByText('Marco Solano ya no puede entrar.')).toBeVisible();
  await expect(page.getByText(email)).toBeHidden();
  expect(problems).toEqual([]);
});

test('bodega entrega equipo y ve los pedidos, y nada más', async ({ page }) => {
  const problems = watch(page);
  await company.person('Ana Mora', {});
  const email = await company.warehouse();
  await page.goto(company.at('/hoy'));
  await enterPassword(page, email, company.password);
  await expect(page).toHaveURL(company.at('/entregar'));
  const menu = page.getByRole('navigation', { name: 'Principal' });
  await expect(menu.getByRole('link', { name: 'Hoy' })).toBeHidden();
  await expect(menu.getByRole('link', { name: 'Ajustes' })).toBeHidden();
  await expectNoOverflow(page);

  await page.getByRole('link', { name: /Ana Mora/ }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await sign(page);
  await page.getByRole('button', { name: 'Guardar entrega' }).click();
  await expect(page.getByRole('heading', { name: 'Entregado' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver el expediente' })).toBeHidden();

  await page.goto(company.at('/pedidos'));
  await expect(page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
  await expectNoOverflow(page);
  for (const path of ['/personal', '/contratistas', '/ajustes/administradores']) {
    await page.goto(company.at(path));
    await expect(page).toHaveURL(company.at('/entregar'));
  }
  await menu.getByRole('link', { name: 'Tu cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Tu cuenta' })).toBeVisible();
  await expectNoOverflow(page);
  expect(problems).toEqual([]);
});
