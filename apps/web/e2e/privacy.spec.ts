import { expect, type Page, test } from '@playwright/test';
import { enterPassword, expectNoOverflow, newCompany, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeEach(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterEach(() => company.remove());

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

/** Downloads a PDF, and says how it is called. */
async function take(page: Page, button: string) {
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  return (await coming).suggestedFilename();
}

test('una persona pide una copia de sus datos y la recibe', async ({
  page,
  browser,
  contextOptions,
}) => {
  const problems = watch(page);
  const ana = await company.person('Ana Mora', { helmet: '2099-01-01' });
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
  const link = await page.request.post(company.at(`/api/people/${ana.id}/induction-link`));
  const { token } = (await link.json()) as { token: string };

  const context = await browser.newContext(contextOptions);
  const phone = await context.newPage();
  await test.step('Ana la pide en su perfil', async () => {
    await phone.goto(company.at(`/perfil#${token}`));
    await phone.getByLabel('PIN nuevo').fill('2580');
    await phone.getByLabel('Repetilo').fill('2580');
    await phone.getByRole('button', { name: 'Crear mi PIN' }).click();
    await phone.getByLabel('Leí y acepto').check();
    await phone.getByRole('button', { name: 'Entrar a mi perfil' }).click();
    await phone.getByLabel('Nombre').fill('Luis Contacto');
    await phone.getByLabel('Teléfono').fill('8888-0000');
    await phone.getByRole('button', { name: 'Guardar' }).click();
    await phone.getByRole('button', { name: 'Ahora no' }).click();
    await phone.getByRole('button', { name: 'Pedir una copia, corregirlos o borrarlos' }).click();
    await expect(heading(phone, 'Tus derechos')).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Mandar la solicitud' }).click();
    await expect(phone.getByText('Tu solicitud ya llegó.')).toBeVisible();
    await expect(phone.getByText('Te responden a más tardar')).toBeVisible();
    await expectNoOverflow(phone);
  });

  await test.step('la encargada la ve y pregunta algo', async () => {
    await page.goto(company.at('/hoy'));
    await page.getByRole('link', { name: 'Solicitudes de datos 1' }).click();
    await expect(page.getByText('1 por responder')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('link', { name: /Ana Mora/ }).click();
    await expect(page.getByText('Respondé a más tardar')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Me falta información para responder' }).click();
    await page.getByLabel('Qué te falta').fill('¿La querés en papel?');
    await page.getByRole('button', { name: 'Preguntarle' }).click();
    await expect(page.getByText('Esperando a la persona')).toBeVisible();
  });

  await test.step('Ana contesta', async () => {
    await phone.reload();
    await phone.getByRole('button', { name: 'Pedir una copia, corregirlos o borrarlos' }).click();
    await phone.getByLabel('Tu respuesta').fill('No, aquí está bien');
    await phone.getByRole('button', { name: 'Contestar' }).click();
    await expect(phone.getByText('Te responden a más tardar')).toBeVisible();
  });

  await test.step('la encargada revisa la copia y responde', async () => {
    await page.reload();
    await expect(page.getByText('No, aquí está bien')).toBeVisible();
    expect(await take(page, 'Descargar la copia')).toBe('copia-de-datos-personales-ana-mora.pdf');
    await page.getByLabel('Se hizo lo que pidió').check();
    await page.getByLabel('Explicáselo').fill('Ya la podés descargar.');
    await page.getByRole('button', { name: 'Responder', exact: true }).click();
    await expect(heading(page, 'La respuesta')).toBeVisible();
    await expectNoOverflow(page);
    expect(await take(page, 'Descargar la constancia')).toBe(
      'solicitud-sobre-datos-personales-ana-mora.pdf',
    );
  });

  await test.step('Ana la descarga', async () => {
    await phone.reload();
    await phone.getByRole('button', { name: 'Pedir una copia, corregirlos o borrarlos' }).click();
    await expect(phone.getByText('Ya la podés descargar.')).toBeVisible();
    await expectNoOverflow(phone);
    expect(await take(phone, 'Descargar mi copia')).toBe('copia-de-datos-personales-ana-mora.pdf');
  });
  await context.close();
  expect(problems).toEqual([]);
});

test('una encargada registra lo que llegó en papel', async ({ page }) => {
  const problems = watch(page);
  await company.person('Ana Mora', {});
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
  await page.goto(company.at('/solicitudes'));
  await page.getByRole('link', { name: 'Registrar' }).click();
  await page.getByLabel('Buscar a la persona').fill('ana');
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Elegir a Ana Mora' }).click();
  await page.getByLabel('Corregir sus datos').check();
  await page.getByLabel('¿Qué está mal').fill('Mi nombre es Anna');
  await page.getByLabel('¿Dónde le respondés?').fill('ana@example.test');
  await page.getByLabel('Vi su cédula').check();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Registrar la solicitud' }).click();
  await expect(heading(page, 'Ana Mora')).toBeVisible();
  await expect(page.getByText('Mi nombre es Anna')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Corregir sus datos' })).toBeVisible();
  await page.getByRole('radio', { name: 'No se puede' }).check();
  await page.getByLabel('Explicáselo').fill('La cédula dice Ana.');
  await page.getByRole('button', { name: 'Responder', exact: true }).click();
  await expect(page.getByText('Falta que se la hagás llegar a ana@example.test')).toBeVisible();
  expect(problems).toEqual([]);
});
