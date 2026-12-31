import { expect, type Page, test } from '@playwright/test';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function take(page: Page, button: string) {
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  return (await coming).suggestedFilename();
}

test('una encargada registra un accidente, avisa al INS y lo investiga', async ({ page }) => {
  const problems = watch(page);
  await company.person('Ana Mora', {});
  await page.goto(company.at('/hoy'));
  await enterPassword(page, company.email, company.password);
  await page.getByRole('link', { name: 'Accidentes', exact: true }).click();
  await expect(heading(page, '¿Desde cuándo contamos?')).toBeVisible();
  await expectNoOverflow(page);

  await test.step('pone desde cuándo contar', async () => {
    await page.getByRole('link', { name: 'Poner la fecha' }).click();
    const today = await page.getByLabel('Último accidente').getAttribute('max');
    const from = new Date(`${today ?? ''}T00:00:00Z`);
    from.setUTCDate(from.getUTCDate() - 40);
    await page.getByLabel('Último accidente').fill(from.toISOString().slice(0, 10));
    await page.getByLabel('Número de póliza').fill('RT-INVENTADA-1');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, '40 días sin accidentes')).toBeVisible();
  });

  await test.step('lo registra', async () => {
    await page.getByRole('link', { name: 'Registrar' }).filter({ visible: true }).click();
    await page.getByLabel('Hora', { exact: true }).fill('09:30');
    await page.getByLabel('Lugar exacto').fill('Bodega 2');
    await page.getByLabel('¿Qué estaba haciendo?').fill('Llevaba una caja.');
    await page.getByLabel('¿Cómo ocurrió').fill('Se resbaló en el piso mojado.');
    await page.getByLabel('¿Usaba su equipo').selectOption('Sí, todo');
    await page.getByLabel('Forma del accidente').selectOption('Se cayó la persona');
    await page.getByLabel('¿Qué lo causó?').selectOption('El ambiente de trabajo');
    await page.getByLabel('Tipo de lesión').selectOption('Torcedura');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Falta decir quién se lesionó.')).toBeVisible();
    await page.getByLabel('Buscar a la persona').fill('ana');
    await page.getByRole('button', { name: 'Elegir a Ana Mora' }).click();
    await page.getByLabel('Rodilla').check();
    await page.getByRole('button', { name: 'Agregar un testigo' }).click();
    await page.getByLabel('Nombre').fill('Testigo Inventado');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, 'Ana Mora')).toBeVisible();
    await expect(page.getByText('Avisá al INS a más tardar')).toBeVisible();
    await expectNoOverflow(page);
  });

  await test.step('lo ve en Hoy y prepara el aviso', async () => {
    await page.goto(company.at('/hoy'));
    await page.getByRole('link', { name: 'Avisar al INS 1' }).click();
    await expect(heading(page, '0 días sin accidentes')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('link', { name: /Ana Mora/ }).click();
    await page.getByRole('button', { name: 'Preparar el aviso' }).click();
    await page.getByLabel('Nacionalidad').fill('Inventada');
    await expectNoOverflow(page);
    expect(await take(page, 'Descargar los datos')).toMatch(/\.pdf$/);
    const day = await page.getByLabel('Se avisó al INS el').getAttribute('max');
    await page.getByLabel('Se avisó al INS el').fill(day ?? '');
    await page.getByRole('button', { name: 'Guardar el seguimiento' }).click();
    await expect(page.getByText('Falta investigarlo')).toBeVisible();
  });

  await test.step('lo investiga y descarga los reportes', async () => {
    await page.getByRole('button', { name: 'Investigarlo' }).click();
    await page.getByLabel('¿Qué estaba inseguro').fill('El piso estaba mojado.');
    await page.getByLabel('¿Por qué eso era posible?').fill('Nadie revisa la gotera.');
    await page.getByLabel('Qué', { exact: true }).fill('Reparar el techo');
    await page.getByLabel('Responsable').fill('Mario Inventado');
    await page.getByLabel('Para el').fill('2030-01-15');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar la investigación' }).click();
    await expect(page.getByText('Hay acciones por hacer')).toBeVisible();
    await page.getByLabel('Ya se hizo').check();
    await page.getByRole('button', { name: 'Guardar la investigación' }).click();
    await expect(page.getByText('Todo está al día')).toBeVisible();
    expect(await take(page, 'Para jefaturas')).toMatch(/\.pdf$/);
    expect(await take(page, 'Expediente completo')).toMatch(/\.pdf$/);
  });

  await test.step('lo corrige y lo anula', async () => {
    await page.getByRole('link', { name: 'Corregir' }).click();
    await expect(page.getByLabel('Rodilla')).toBeChecked();
    await page.getByLabel('Lugar exacto').fill('Bodega 3');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Bodega 3')).toBeVisible();
    await page.getByRole('button', { name: 'Se registró por error' }).click();
    await page.getByLabel('Por qué no cuenta').fill('Era una prueba');
    await page.getByRole('button', { name: 'Anular' }).click();
    await expect(page.getByText('No cuenta: Era una prueba')).toBeVisible();
    await page.goto(company.at('/accidentes'));
    await expect(heading(page, '40 días sin accidentes')).toBeVisible();
    expect(await take(page, 'Descargar el año en Excel')).toMatch(/\.xlsx$/);
  });
  expect(problems).toEqual([]);
});

test('un incidente sin lesión no corta la cuenta ni se avisa al INS', async ({ page }) => {
  await page.goto(company.at('/accidentes/nuevo'));
  await enterPassword(page, company.email, company.password);
  await page.getByLabel('No, es un incidente').check();
  await expect(page.getByLabel('Tipo de lesión')).toHaveCount(0);
  await page.getByLabel('Hora', { exact: true }).fill('09:30');
  await page.getByRole('combobox', { name: /^Lugar/ }).selectOption('En otro lugar de la planta');
  await page.getByLabel('Lugar exacto').fill('Andén');
  await page.getByLabel('¿Qué estaba haciendo?').fill('Nada, pasaba por ahí.');
  await page.getByLabel('¿Cómo ocurrió').fill('Cayó una caja y no golpeó a nadie.');
  await page.getByLabel('¿Usaba su equipo').selectOption('Sí, todo');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(heading(page, 'Incidente sin lesión')).toBeVisible();
  await expect(page.getByText('Falta investigarlo')).toBeVisible();
  await expect(heading(page, 'Aviso al INS')).toHaveCount(0);
  await expectNoOverflow(page);
});
