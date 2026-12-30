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

  await page.goto('/');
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
  await page.goto('/hoy?ver=soon');
  await expect(people).toHaveText(['Berta Inventada', 'Ana Inventada']);
  await expect(page.getByRole('link', { name: 'Por vencer' })).toBeInViewport({ ratio: 1 });
  await expectNoOverflow(page);
  expect(problems).toEqual([]);
});
