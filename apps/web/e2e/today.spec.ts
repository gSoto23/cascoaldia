import { expect, test } from '@playwright/test';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

const LATER = '2099-01-01';
const inDays = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

test('lo urgente sale primero, y el filtro que está puesto se ve', async ({ page, isMobile }) => {
  const problems = watch(page);
  await company.person('Ana Inventada', { induction: LATER, helmet: inDays(20) });
  await company.person('Berta Inventada', { induction: LATER, helmet: inDays(5) });
  await company.person('Wálter Inventado', { helmet: LATER });
  await company.person('Óscar Inventado', { induction: LATER });
  await company.person('Elsa Inventada', { induction: LATER, helmet: LATER });

  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('heading', { name: '3 de 5 personas están al día' })).toBeVisible();
  const people = page.locator('.table .cover');
  await expect(people).toHaveText([
    'Óscar Inventado',
    'Wálter Inventado',
    'Berta Inventada',
    'Ana Inventada',
  ]);
  await expect(page.getByRole('link', { name: 'Ver inducción: Wálter Inventado' })).toBeVisible();
  await expect(page.getByText('Falta casco').filter({ visible: true })).toBeVisible();

  const filter = page.getByLabel('Filtrar por puesto');
  if (isMobile) {
    await expect(filter).toBeHidden();
    await page.getByRole('button', { name: 'Filtrar' }).click();
  }
  await expect(filter).toBeVisible();
  await expectNoOverflow(page);

  // Opened from its address, the row would start at the beginning.
  await page.goto(company.at('/hoy?ver=soon'));
  await expect(people).toHaveText(['Berta Inventada', 'Ana Inventada']);
  await expect(page.getByRole('link', { name: 'Por vencer' })).toBeInViewport({ ratio: 1 });
  await expectNoOverflow(page);

  // On a phone a sign and a line say what the columns say on a computer.
  await company.person('Pablo Inventado', { induction: inDays(9), helmet: LATER });
  await page.goto(company.at('/personal'));
  await expect(people).toHaveText([
    'Ana Inventada',
    'Berta Inventada',
    'Elsa Inventada',
    'Óscar Inventado',
    'Pablo Inventado',
    'Wálter Inventado',
  ]);
  if (isMobile) {
    const pablo = page.getByRole('listitem').filter({ hasText: 'Pablo' });
    await expect(pablo.getByLabel('Tiene algo por vencer')).toBeVisible();
    await expect(pablo.getByText(/^Inducción: \d+ días$/).first()).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Todos 6' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Contratistas/ })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Carnés' })).toBeInViewport();
  await expectNoOverflow(page);

  // These people were created without a signature file.
  await page.route('**/api/deliveries/*/signature', (route) => route.fulfill({ status: 204 }));

  // The record says the same, and its main button does what is pending.
  await page.getByRole('link', { name: 'Pablo Inventado' }).click();
  await expect(
    page.getByRole('heading', { name: /^Se le vence: inducción en \d+ días$/ }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hacer la inducción' })).toBeInViewport();
  await expectNoOverflow(page);
  await page.goto(company.at('/personal'));
  await page.getByRole('link', { name: 'Berta Inventada' }).click();
  await expect(page.getByRole('heading', { name: /^Se le vence: casco en/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hacer la inducción' })).toBeHidden();
  expect(problems).toEqual([]);
});
