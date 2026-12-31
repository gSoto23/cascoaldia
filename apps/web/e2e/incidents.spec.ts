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

test('una encargada registra un incidente, avisa y lo cierra', async ({
  page,
  browser,
  contextOptions,
}) => {
  const problems = watch(page);
  const ana = await company.person('Ana Mora', {});
  await page.goto(company.at('/ajustes/incidentes'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByText('No hay ninguno registrado.')).toBeVisible();
  await expectNoOverflow(page);

  await test.step('lo registra', async () => {
    await page.getByRole('link', { name: 'Registrar un incidente' }).click();
    const day = await page.getByLabel('Día en que se supo').inputValue();
    await page.getByLabel('Día en que ocurrió').fill(day);
    await page.getByLabel('Qué pasó, sin nombrar').fill('Se perdió un celular.');
    await page.getByLabel('Qué datos quedaron').fill('Nombre y cédula');
    await page.getByLabel('Qué se hizo de inmediato').fill('Se desconectó.');
    await page.getByLabel('Dónde pueden pedir').fill('Oficina de seguridad');
    await page.getByLabel('Solo a algunas personas').check();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Falta decir a quién afectó.')).toBeVisible();
    await page.getByRole('button', { name: 'Agregar una persona' }).click();
    await page.getByLabel('Buscar a la persona').fill('ana');
    await page.getByRole('button', { name: 'Elegir a Ana Mora' }).click();
    await expect(page.getByRole('button', { name: 'Quitar a Ana Mora' })).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Avisá a las personas y a la PRODHAB')).toBeVisible();
    await expectNoOverflow(page);
  });

  await test.step('lo ve en Hoy y lo corrige', async () => {
    await page.goto(company.at('/hoy'));
    await page.getByRole('link', { name: 'Avisar un incidente 1' }).click();
    await page.getByRole('link', { name: /Ocurrió el/ }).click();
    await page.getByRole('link', { name: 'Corregir o completar' }).click();
    await page.getByLabel('Qué se hizo de inmediato').fill('Se desconectó el celular.');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Se desconectó el celular.')).toBeVisible();
    expect(await take(page, 'Descargar el aviso')).toMatch(/^aviso-de-incidente.*\.pdf$/);
    expect(await take(page, 'Descargar la lista de personas')).toMatch(
      /^personas-afectadas.*xlsx$/,
    );
  });

  await test.step('avisa a las personas, y Ana lo ve en su perfil', async () => {
    await page.getByLabel('¿Cómo se avisó?').first().fill('En su perfil');
    await page.getByRole('button', { name: 'Ya avisé a las personas' }).click();
    await expect(page.getByText('Avisá a la PRODHAB')).toBeVisible();

    const link = await page.request.post(company.at(`/api/people/${ana.id}/induction-link`));
    const { token } = (await link.json()) as { token: string };
    const context = await browser.newContext(contextOptions);
    const phone = await context.newPage();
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
    await expect(heading(phone, 'Aviso sobre tus datos')).toBeVisible();
    await expect(phone.getByText('Oficina de seguridad')).toBeVisible();
    await expectNoOverflow(phone);
    await context.close();
  });

  await test.step('avisa a la PRODHAB y lo cierra', async () => {
    await page.getByLabel('¿Cómo se avisó?').fill('Por correo');
    await page.getByRole('button', { name: 'Ya avisé a la PRODHAB' }).click();
    await page.getByLabel('Qué encontraste').fill('Nadie lo usó. Ahora se bloquea solo.');
    await page.getByRole('button', { name: 'Cerrar el incidente' }).click();
    await expect(heading(page, 'La revisión')).toBeVisible();
    await expectNoOverflow(page);
  });
  expect(problems).toEqual([]);
});

test('lo que no afectó datos se cierra sin avisar', async ({ page }) => {
  await page.goto(company.at('/ajustes/incidentes'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByText('No hay ninguno registrado.')).toBeVisible();
  const today = await page.evaluate(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Costa_Rica' }).format(),
  );
  const id = crypto.randomUUID();
  const saved = await page.request.put(company.at(`/api/incidents/${id}`), {
    data: {
      occurredOn: today,
      knownOn: today,
      nature: 'Se perdió un celular.',
      data: 'Nombre',
      actions: 'Se desconectó.',
      contact: 'Oficina',
      everyone: true,
      people: [],
      others: 'Un contacto',
    },
  });
  expect(saved.status()).toBe(204);
  await page.goto(company.at(`/ajustes/incidentes/${id}`));
  await page.getByRole('button', { name: 'Al final no afectó datos' }).click();
  await page.getByLabel('Por qué no afectó datos').fill('Apareció apagado.');
  await page.getByRole('button', { name: 'Cerrar sin avisar' }).click();
  await expect(page.getByText('No afectó datos,')).toBeVisible();
  await expectNoOverflow(page);
});
