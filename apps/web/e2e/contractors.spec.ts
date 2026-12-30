import { expect, type Page, test } from '@playwright/test';
import sharp from 'sharp';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterAll(() => company.remove());

const nextYear = `${new Date().getFullYear() + 1}-06-30`;
const policy = 'Póliza de riesgos del trabajo';
const pdf = {
  name: 'poliza.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n% Invented document\n%%EOF\n'),
};

async function sendDocument(page: Page, button: string, file: typeof pdf) {
  await page.getByRole('button', { name: button, exact: true }).first().click();
  await page.getByLabel(`Archivo: ${policy}`).setInputFiles(file);
  await page.getByLabel('¿Hasta cuándo vale?').fill(nextYear);
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText('La planta lo está revisando')).toBeVisible();
}

test('una póliza vencida detiene a la gente de la empresa, y renovarla la habilita', async ({
  page,
  browser,
}) => {
  test.slow();
  const problems = watch(page);
  // The company opens its link on another phone, without any session.
  const outside = await browser.newContext(test.info().project.use);
  const guest = await outside.newPage();
  const guestProblems = watch(guest);
  const approve = async () => {
    await page.reload();
    await expect(page.getByText('Por revisar.')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Aprobar' }).click();
    await expect(page.getByText('Por revisar.')).toBeHidden();
  };
  const stopped = page.getByText('Nadie de este contratista pasa');

  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();

  await test.step('crear el puesto y la empresa', async () => {
    await page.goto(company.at('/ajustes/equipo/nuevo'));
    await page.getByLabel('Nombre').fill('Casco');
    await page.getByLabel('¿Cada cuántos días se cambia?').fill('730');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('heading', { name: 'Equipo de protección' })).toBeVisible();
    await page.goto(company.at('/ajustes/puestos/nuevo'));
    await page.getByLabel('Nombre del puesto').fill('Soldadura');
    await page.getByRole('checkbox', { name: 'Casco' }).check();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('heading', { name: 'Puestos' })).toBeVisible();

    await page.getByRole('link', { name: 'Contratistas', exact: true }).click();
    // Settings also has links to add things, so wait until it is gone.
    await expect(page.getByRole('heading', { name: 'Contratistas', level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'Agregar' }).click();
    await page.getByLabel('Razón social').fill('Taller Inventado');
    await page.getByLabel(policy).check();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(stopped).toBeVisible();
  });

  await test.step('la empresa sube su póliza y su gente con el enlace', async () => {
    await page.getByRole('button', { name: 'Crear el enlace' }).click();
    const address = await page.getByLabel('Mandáselo solo a su contacto').inputValue();
    await expectNoOverflow(page);
    await guest.goto(address);
    await expect(guest.getByRole('heading', { name: 'Taller Inventado' })).toBeVisible();
    await sendDocument(guest, 'Subir', pdf);
    for (const [name, id] of [
      ['Ana Inventada', '1-9999-0001'],
      ['Beto Inventado', '199990002'],
    ] as const) {
      await guest.getByLabel('Nombre completo').fill(name);
      await guest.getByLabel('Cédula').fill(id);
      await guest.getByLabel('¿Qué trabajo hace?').fill('Soldadura');
      await guest.getByRole('button', { name: 'Agregar a la lista' }).click();
      await expect(guest.getByText(name)).toBeVisible();
    }
    await expectNoOverflow(guest);
  });

  await test.step('la encargada autoriza a la gente y aprueba la póliza', async () => {
    await page.reload();
    for (let i = 0; i < 2; i++) {
      await page.getByRole('link', { name: 'Autorizar' }).first().click();
      await expect(page.getByLabel('Cédula')).toHaveValue(/^1-9999-000[12]$/);
      await page.getByLabel('Último día').fill(nextYear);
      await page.getByLabel('¿A qué áreas entra?').fill('Taller');
      await page.getByLabel('Puesto').selectOption({ label: 'Soldadura' });
      await expectNoOverflow(page);
      await page.getByRole('button', { name: 'Autorizar' }).click();
      await expect(page.getByRole('heading', { name: 'Su gente' })).toBeVisible();
    }
    await expect(page.getByLabel('No pasa')).toHaveCount(2);
    await approve();
    await expect(stopped).toBeHidden();
    await expect(page.getByLabel('Autorización al día')).toHaveCount(2);
    await expectNoOverflow(page);
  });

  await test.step('revisar el equipo que trae una persona', async () => {
    await page.getByRole('link', { name: 'Expediente' }).first().click();
    await page.getByRole('link', { name: 'Revisar su equipo' }).click();
    await page.getByRole('checkbox', { name: 'Casco' }).check();
    await page.getByLabel('¿Hasta cuándo vale esta revisión?').fill(nextYear);
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar la revisión' }).click();
    await expect(page.getByRole('heading', { name: 'Le falta: inducción' })).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('link', { name: 'Taller Inventado' }).click();
  });

  await test.step('la planilla tiene que nombrar a cada persona', async () => {
    const payroll = async (required: boolean) => {
      await page.getByRole('link', { name: 'Editar el contratista' }).click();
      await page.getByLabel('Planilla de la CCSS').setChecked(required);
      await page.getByRole('button', { name: 'Guardar' }).click();
      await expect(page.getByRole('heading', { name: 'Su gente' })).toBeVisible();
    };
    await payroll(true);
    await expect(page.getByLabel('No pasa')).toHaveCount(2);
    // The manager can upload it too.
    await page.getByRole('button', { name: 'Subir' }).click();
    await page.getByLabel('Archivo: Planilla de la CCSS').setInputFiles(pdf);
    await page.getByLabel('¿Hasta cuándo vale?').fill(nextYear);
    await page.getByRole('button', { name: 'Enviar' }).click();
    await page.getByLabel('Ana Inventada', { exact: true }).check();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Aprobar' }).click();
    await expect(page.getByLabel('Autorización al día')).toHaveCount(1);
    await expect(page.getByText('No aparece en la planilla de su empresa.')).toBeVisible();
    await expectNoOverflow(page);
    await payroll(false);
    await expect(page.getByLabel('Autorización al día')).toHaveCount(2);
  });

  await test.step('la póliza vence y nadie pasa', async () => {
    await company.expire('work_risk');
    await page.reload();
    await expect(stopped).toBeVisible();
    await expect(page.getByLabel('No pasa')).toHaveCount(2);
    await expectNoOverflow(page);
    await page.goto(company.at('/personal'));
    await expect(page.getByLabel('Su empresa no está al día')).toHaveCount(2);
    await expectNoOverflow(page);
    await page.goBack();
  });

  await test.step('la devuelven con un motivo, la empresa la renueva y todos pasan', async () => {
    await guest.reload();
    await expect(guest.getByText('Venció el')).toBeVisible();
    await sendDocument(guest, 'Renovar', pdf);
    await page.reload();
    await page.getByRole('button', { name: 'Devolver con un motivo' }).click();
    await page.getByLabel('¿Qué tiene que corregir?').fill('No se lee la fecha.');
    await page.getByRole('button', { name: 'Devolver', exact: true }).click();
    await expect(page.getByText('Por revisar.')).toBeHidden();
    await expect(stopped).toBeVisible();

    await guest.reload();
    await expect(guest.getByText('Te lo devolvieron: No se lee la fecha.')).toBeVisible();
    await expectNoOverflow(guest);
    // This time, a photo of the paper, heavier than the server keeps.
    const photo = await sharp({
      create: { width: 3000, height: 4000, channels: 3, background: '#f4f1e8' },
    })
      .jpeg()
      .toBuffer();
    await sendDocument(guest, 'Renovar', {
      name: 'poliza.jpg',
      mimeType: 'image/jpeg',
      buffer: photo,
    });
    await approve();
    await expect(stopped).toBeHidden();
    await expect(page.getByLabel('Autorización al día')).toHaveCount(2);
  });

  await test.step('el enlace apagado ya no abre nada', async () => {
    await page.getByRole('button', { name: 'Apagar el enlace' }).click();
    await expect(page.getByRole('button', { name: 'Crear el enlace' })).toBeVisible();
    await guest.reload();
    await expect(guest.getByText('Este enlace ya no sirve.')).toBeVisible();
    await expectNoOverflow(guest);
  });

  await outside.close();
  expect([...problems, ...guestProblems]).toEqual([]);
});
