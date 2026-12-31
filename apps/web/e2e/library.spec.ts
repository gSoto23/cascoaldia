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

test('quien administra cierra un curso desde cualquier parte y descarga el afiche', async ({
  page,
}) => {
  const problems = watch(page);
  await page.goto(company.at('/ajustes/biblioteca/equipment'));
  await enterPassword(page, company.email, company.password);
  const look = page.getByRole('button', { name: 'Ver el curso' });
  const close = page.getByRole('button', { name: 'Cerrar', exact: true });
  await look.click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expectNoOverflow(page);
  await close.click();
  await look.click();
  const next = page.getByRole('button', { name: /^(Siguiente|Ir al examen)$/ });
  while (await next.isVisible()) {
    await next.click();
    if (await page.getByRole('radiogroup').isVisible()) break;
  }
  await close.click();
  await expect(look).toBeVisible();

  await page.goto(company.at('/ajustes/perfil'));
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar el afiche en PDF' }).click();
  expect((await saved).suggestedFilename()).toBe('afiche-radarepp.pdf');
  expect(problems).toEqual([]);
});
