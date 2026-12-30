import { expect, type Page, test } from '@playwright/test';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

test('cada equipo se pide con la talla que le toca, y quien no la tiene sale por nombre', async ({
  page,
  browser,
}) => {
  const problems = watch(page);
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();

  await test.step('el tipo de equipo ya dice si va por talla', async () => {
    for (const [type, name, sized] of [
      ['Zapatos o botas', 'Botas con puntera', true],
      ['Respirador de media cara', 'Respirador para pintura', true],
      ['Orejeras', 'Orejeras', false],
    ] as const) {
      await page.goto(company.at('/ajustes/equipo/nuevo'));
      await page.getByLabel('Nombre').fill(name);
      await page.getByText(type, { exact: true }).click();
      await expect(page.getByRole('radio', { name: type, exact: true })).toBeChecked();
      const bySize = page.getByRole('checkbox', { name: /Se pide por talla/ });
      await expect(bySize).toBeChecked({ checked: sized });
      await page.getByLabel('¿Cada cuántos días se cambia?').fill('180');
      await expectNoOverflow(page);
      await page.getByRole('button', { name: 'Guardar' }).click();
      await expect(heading(page, 'Equipo de protección')).toBeVisible();
    }
    await page.goto(company.at('/ajustes/puestos/nuevo'));
    await page.getByLabel('Nombre del puesto').fill('Pintura');
    for (const name of ['Botas con puntera', 'Respirador para pintura', 'Orejeras']) {
      await page.getByRole('checkbox', { name }).check();
    }
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, 'Puestos')).toBeVisible();
  });

  const add = async (name: string, number: string, shoes: string) => {
    await page.goto(company.at('/personal/nueva'));
    await page.getByLabel('Nombre completo').fill(name);
    await page.getByLabel('Cédula').fill(number);
    await page.getByLabel('Puesto').selectOption({ label: 'Pintura' });
    await expect(page.getByLabel('Talla de ropa')).toBeHidden();
    await page.getByLabel('Talla de calzado').fill(shoes);
    if (shoes) await page.getByLabel('Talla de respirador').fill('m');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, name)).toBeVisible();
  };

  await test.step('se piden solo las tallas de su puesto', async () => {
    await add('Beto Inventado', '1-9999-0002', '41');
    await expect(page.getByRole('region', { name: 'Tallas' })).toContainText('calzado41');
    await expect(page.getByRole('region', { name: 'Tallas' })).toContainText('respiradorM');
    await add('Ana Inventada', '1-9999-0001', '');
    await expect(page.getByRole('region', { name: 'Tallas' })).toContainText('calzadoFalta');
    await expectNoOverflow(page);
  });

  await page.getByRole('button', { name: 'Crear el enlace' }).click();
  const address = await page.getByLabel('Mandáselo solo a Ana Inventada').inputValue();

  await test.step('el pedido no suma a quien le falta, y dice quién es', async () => {
    await page.goto(company.at('/pedidos'));
    await expect(page.getByLabel('Botas con puntera, talla 41')).toHaveValue('1');
    await expect(page.getByLabel('Orejeras', { exact: true })).toHaveValue('2');
    const unsized = page.getByRole('region', { name: 'Falta la talla' });
    await expect(unsized).toContainText('Ana Inventada');
    await expect(unsized).toContainText('calzado y respirador');
    await expect(unsized).not.toContainText('Beto');
    await expectNoOverflow(page);
  });

  await test.step('la persona pone sus tallas en su perfil', async () => {
    const context = await browser.newContext();
    const phone = await context.newPage();
    await phone.goto(address);
    await phone.getByLabel('PIN nuevo').fill('2580');
    await phone.getByLabel('Repetilo').fill('2580');
    await phone.getByRole('button', { name: 'Crear mi PIN' }).click();
    await phone.getByRole('checkbox').check();
    await phone.getByRole('button', { name: 'Entrar a mi perfil' }).click();
    await phone.getByLabel('Nombre del contacto').fill('Rosa Inventada');
    await phone.getByLabel('Teléfono del contacto').fill('0000-0001');
    await phone.getByRole('button', { name: 'Guardar' }).click();
    await phone.getByRole('button', { name: 'Ahora no' }).click();
    await expect(phone.getByText('Falta tu talla de calzado y respirador.')).toBeVisible();
    await phone.getByRole('button', { name: 'Actualizar mis datos' }).click();
    await phone.getByLabel('Talla de calzado').fill('37');
    await phone.getByLabel('Talla de respirador').fill('s');
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Guardar mis tallas' }).click();
    await expect(phone.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible();
    await expect(phone.getByText('Falta tu talla')).toBeHidden();
    await context.close();
  });

  await test.step('y entra al pedido', async () => {
    await page.reload();
    await expect(page.getByLabel('Botas con puntera, talla 37')).toHaveValue('1');
    await expect(page.getByLabel('Respirador para pintura, talla S')).toHaveValue('1');
    await expect(page.getByRole('region', { name: 'Falta la talla' })).toBeHidden();
    await expectNoOverflow(page);
  });
  expect(problems).toEqual([]);
});

test('el Excel trae cada talla, y también sirve el que tenía una sola', async ({ page }) => {
  const problems = watch(page);
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
  await page.goto(company.at('/personal'));
  await page.getByRole('link', { name: 'Cargar desde Excel' }).click();
  const file = page.getByLabel('Elegir el archivo');
  await file.setInputFiles('apps/web/public/plantilla-personal.xlsx');
  await expect(
    page.getByText('Ropa M, pantalón 32, calzado 40, guantes L, respirador M'),
  ).toBeVisible();
  await expect(page.getByText('Ropa L, calzado 42')).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Elegir otro archivo' }).click();
  await file.setInputFiles('docs/ejemplos/planta-400-personas.xlsx');
  await expect(page.getByText(/^Ropa (\w+), guantes \1$/).first()).toBeVisible();
  expect(problems).toEqual([]);
});
