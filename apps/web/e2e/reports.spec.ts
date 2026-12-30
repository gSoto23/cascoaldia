import { expect, type Page, test } from '@playwright/test';
import { dayOf } from '@radarepp/rules';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import readExcel from 'read-excel-file/node';
import sharp from 'sharp';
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
  const file = await coming;
  return { name: file.suggestedFilename(), content: await readFile(await file.path()) };
}

/** Every cell of every sheet, as a spreadsheet program reads it. */
const cells = async (content: Buffer) =>
  (await readExcel(content)).flatMap(({ sheet, data }) => [sheet, ...data.flat()]);

test('una encargada saca el historial de una persona y el de un contratista', async ({ page }) => {
  const problems = watch(page);
  const ana = await company.person('Ana Mora', { induction: '2099-01-01' });
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);

  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();
  const { equipment } = (await (await page.request.get(company.at('/api/catalog'))).json()) as {
    equipment: { id: string }[];
  };
  const signature = await sharp({
    create: { width: 300, height: 100, channels: 3, background: '#000' },
  })
    .png()
    .toBuffer();
  const delivery = await page.request.post(company.at('/api/deliveries'), {
    data: {
      id: randomUUID(),
      personId: ana.id,
      equipmentIds: equipment.map(({ id }) => id),
      signature: signature.toString('base64'),
    },
  });
  expect(delivery.status()).toBe(204);

  await test.step('desde la página de la persona', async () => {
    await page.getByRole('link', { name: 'Usuarios', exact: true }).click();
    // The table of Hoy has the same name, and may still be there.
    await expect(heading(page, 'Usuarios')).toBeVisible();
    await page.getByRole('link', { name: /Ana Mora/ }).click();
    const pdf = await take(page, 'Historial de Ana Mora en PDF');
    expect(pdf.name).toBe('historial-ana-mora.pdf');
    expect(pdf.content.subarray(0, 5).toString()).toBe('%PDF-');
    await expectNoOverflow(page);
  });

  await test.step('crear una empresa y sacar el suyo', async () => {
    await page.goto(company.at('/contratistas/nueva'));
    await page.getByLabel('Razón social').fill('Taller Inventado');
    await page.getByLabel('Contacto', { exact: true }).fill('Persona Inventada');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, 'Taller Inventado')).toBeVisible();
    const { name, content } = await take(page, 'Historial de Taller Inventado en Excel');
    expect(name).toBe('historial-de-contratista-taller-inventado.xlsx');
    expect(await cells(content)).toEqual(
      expect.arrayContaining(['Documentos', 'Personas', 'Taller Inventado']),
    );
  });

  await test.step('desde los reportes, también de quien ya no viene', async () => {
    await page.getByRole('link', { name: 'Ingresos', exact: true }).click();
    await page.getByRole('link', { name: 'Reportes' }).click();
    await page.getByRole('searchbox').fill('ana');
    const { content } = await take(page, 'Historial de Ana Mora en Excel');
    const read = await cells(content);
    expect(read).toEqual(expect.arrayContaining(['Ana Mora', 'Aprobó', 'Pasa']));
    // The dates are dates, not text.
    expect(read).toContainEqual(new Date('2026-01-01'));
    await expectNoOverflow(page);
    await page.getByRole('searchbox').fill('nadie');
    await expect(page.getByText('No hay nadie con ese dato.')).toBeVisible();
  });

  await test.step('con muchos contratistas, se buscan por su nombre', async () => {
    for (const one of ['Álamo', 'Bruma', 'Ceiba', 'Duna', 'Espiga', 'Faro', 'Gaviota', 'Higuera']) {
      const added = await page.request.post(company.at('/api/contractors'), {
        data: {
          name: `${one} Inventada`,
          legalId: '',
          contactName: 'Persona Inventada',
          contactEmail: 'contacto@inventada.test',
          contactPhone: '',
          requirements: ['work_risk'],
        },
      });
      expect(added.ok()).toBe(true);
    }
    await page.reload();
    const search = page.getByRole('searchbox', { name: 'Buscar un contratista' });
    await search.fill('ALAMO');
    await expect(page.getByRole('button', { name: /^Historial de .* en PDF$/ })).toHaveCount(1);
    await expect(page.getByText('Álamo Inventada')).toBeVisible();
    await expectNoOverflow(page);
  });

  await test.step('entre dos fechas', async () => {
    await page.getByRole('button', { name: 'Entregas firmadas', exact: true }).click();
    await page.getByLabel('Desde').fill('2026-01-01');
    await page.getByLabel('Hasta').fill('2025-12-31');
    await expect(page.getByRole('alert')).toHaveText('La primera fecha va antes que la segunda.');
    const today = dayOf(new Date());
    await page.getByLabel('Hasta').fill(today);
    const { name, content } = await take(page, 'Entregas firmadas entre las dos fechas en Excel');
    expect(name).toBe(`entregas-firmadas-2026-01-01-a-${today}.xlsx`);
    expect(await cells(content)).toContain('Ana Mora');
  });
  expect(problems).toEqual([]);
});

test('una encargada pide lo que hace falta, y no se lo piden dos veces', async ({ page }) => {
  const problems = watch(page);
  await company.person('Ana Mora', {});
  await company.person('Luis Vega', {});
  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await page.getByRole('link', { name: /Por pedir/ }).click();
  await expect(heading(page, 'Pedidos')).toBeVisible();
  await expect(page.getByLabel('Casco')).toHaveValue('2');
  await expect(page.getByText('2 personas')).toBeVisible();
  await expectNoOverflow(page);

  await page.getByLabel('Casco').fill('1');
  await page.getByRole('button', { name: 'Hacer el pedido' }).click();
  await expect(heading(page, 'Qué hace falta')).toBeHidden();
  await expect(page.getByRole('heading', { name: /^Pedido del/ })).toBeVisible();
  const mail = await page.getByRole('link', { name: 'Mandarlo por correo' }).getAttribute('href');
  const body = new URLSearchParams(mail?.split('?')[1]).get('body');
  expect(body).toContain('- Casco: 1\n');
  expect(body).toContain('Planta Inventada');
  await expectNoOverflow(page);

  await page.getByRole('link', { name: 'Volver' }).click();
  await expect(page.getByLabel('Casco')).toHaveValue('1');
  await expect(page.getByText('1 persona. Ya pedido para 1 persona')).toBeVisible();

  await page.getByRole('link', { name: /Casco: 1/ }).click();
  await page.getByRole('button', { name: 'Este pedido no se hizo' }).click();
  await page.getByRole('button', { name: 'Devolverlo a la lista' }).click();
  await expect(page.getByText('Lo que hace falta volvió a la lista.')).toBeVisible();
  await page.getByRole('link', { name: 'Volver' }).click();
  await expect(page.getByLabel('Casco')).toHaveValue('2');

  // With everything ordered there is nothing to fill in, but more can be ordered.
  await page.getByRole('button', { name: 'Hacer el pedido' }).click();
  await expect(page.getByRole('heading', { name: /^Pedido del/ })).toBeVisible();
  await page.getByRole('link', { name: 'Volver' }).click();
  await expect(page.getByText('Todo lo que hace falta ya está pedido.')).toBeVisible();
  await expect(page.getByText('Nada por pedir')).toBeVisible();
  await expect(page.getByLabel('Casco')).toBeHidden();
  await page.getByText('Pedir más de lo mismo').click();
  await page.getByLabel('Casco').fill('3');
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Hacer el pedido' }).click();
  await expect(page.getByRole('heading', { name: /^Pedido del/ })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Casco' })).toHaveText('Casco3');
  expect(problems).toEqual([]);
});
