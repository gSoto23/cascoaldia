import { expect, test } from '@playwright/test';
import { library } from '../../api/src/induction/library.js';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';
import { practice } from './practice.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  company = await newCompany('Planta de Prueba');
});

test.afterAll(async () => {
  await company.remove();
});

test('todas las actividades de la biblioteca se pueden hacer', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
  for (const { key, content } of library) {
    await test.step(key, async () => {
      await page.goto(company.at(`/ajustes/biblioteca/${key}`));
      await page.getByRole('button', { name: 'Ver el curso' }).click();
      for (const lesson of content.lessons) {
        await expect(page.getByRole('heading', { name: lesson.title, exact: true })).toBeVisible();
        await practice(page, lesson);
        await expectNoOverflow(page);
        await page.getByRole('button', { name: /^(Siguiente|Ir al examen)$/ }).click();
      }
    });
  }
  expect(problems).toEqual([]);
});
