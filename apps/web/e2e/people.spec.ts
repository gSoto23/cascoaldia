import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { enterPassword, expectNoOverflow, newCompany, sign, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterAll(() => company.remove());

test('una encargada carga 400 personas y firma una entrega', async ({ page, isMobile }, {
  project,
}) => {
  test.slow();
  const problems = watch(page);

  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();

  await test.step('cargar desde Excel', async () => {
    await page.getByRole('link', { name: 'Cargar desde Excel' }).click();
    await page
      .getByLabel('Elegir el archivo')
      .setInputFiles('docs/ejemplos/planta-400-personas.xlsx');
    await expect(page.getByRole('heading', { name: '400 personas' })).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Cargar 400 personas' }).click();
    await expect(page.getByRole('heading', { name: 'Lista cargada' })).toBeVisible();
    await expect(page.getByText('400 personas nuevas.')).toBeVisible();
  });

  await test.step('crear el equipo y pedirlo en un puesto', async () => {
    await page.getByRole('link', { name: 'Elegir el equipo' }).click();
    await page.getByRole('link', { name: 'Primero agregá el equipo' }).click();
    for (const [name, days] of [
      ['Casco', '730'],
      ['Guantes', '60'],
    ] as const) {
      await page.getByRole('link', { name: 'Agregar' }).click();
      await page.getByLabel('Nombre').fill(name);
      await page.getByText(name, { exact: true }).click();
      await page.getByLabel('¿Cada cuántos días se cambia?').fill(days);
      await page.getByLabel('Qué hacer, al entregarlo').fill('Revisalo antes de usarlo.');
      await expectNoOverflow(page);
      await page.getByRole('button', { name: 'Guardar' }).click();
      await expect(page.getByRole('heading', { name: 'Equipo de protección' })).toBeVisible();
    }
    await page.goto(company.at('/ajustes/puestos'));
    await page.getByRole('link', { name: 'Bodega' }).click();
    await page.getByRole('checkbox', { name: 'Casco' }).check();
    await page.getByLabel('Guantes').check();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Casco, Guantes')).toBeVisible();
  });

  await test.step('buscar a una persona y ponerle foto', async () => {
    await page.getByRole('link', { name: 'Usuarios', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Todos 400' })).toBeVisible();
    // Of a big list only a part arrives, and going back keeps the page.
    await expect(page.getByText('1 a 50 de 400')).toBeVisible();
    const names = page.locator('.table .cover');
    const first = await names.first().innerText();
    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect(page.getByText('51 a 100 de 400')).toBeVisible();
    await expect(names).toHaveCount(50);
    await expect(names.first()).not.toHaveText(first);
    await expectNoOverflow(page);
    await names.first().click();
    await expect(page.getByRole('heading', { name: /^Le falta: inducción/ })).toBeVisible();
    await page.goBack();
    await expect(page.getByText('51 a 100 de 400')).toBeVisible();
    await page.getByRole('button', { name: 'Les falta equipo' }).click();
    // Another filter starts from its beginning.
    await expect(page.getByText('51 a 100 de 400')).toBeHidden();
    expect(page.url()).not.toContain('pagina');
    // Without the accent: people search the way they type.
    await page.getByLabel('Buscar').fill('esquivel');
    await expectNoOverflow(page);
    await page.getByRole('listitem').first().getByRole('link').click();
    await expect(
      page.getByRole('heading', { name: 'Le falta: inducción, casco y guantes' }),
    ).toBeVisible();

    // As heavy as a real one. The server takes 2 MB at most, so the phone has to shrink it.
    const photo = await sharp({
      create: {
        width: 3000,
        height: 4000,
        channels: 3,
        noise: { type: 'gaussian', mean: 128, sigma: 20 },
        background: '#b97f5c',
      },
    })
      .jpeg()
      .toBuffer();
    expect(photo.length).toBeGreaterThan(3_000_000);
    await page
      .getByLabel('Agregar la foto')
      .setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: photo });
    await expect(page.getByText('Cambiar la foto')).toBeVisible();
    await expectNoOverflow(page);
  });

  await test.step('entregar con firma', async () => {
    await page.getByRole('main').getByRole('link', { name: 'Entregar equipo' }).click();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await page.getByRole('button', { name: 'Entendido, sigue guantes' }).click();
    await page.getByRole('button', { name: 'Guardar entrega' }).click();
    await expect(page.getByRole('alert')).toHaveText('Falta la firma.');
    await sign(page);
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Guardar entrega' }).click();
    await expect(page.getByRole('heading', { name: 'Entregado' })).toBeVisible();

    await page.getByRole('link', { name: 'Ver el expediente' }).click();
    await expect(page.getByRole('heading', { name: 'Le falta: inducción' })).toBeVisible();
    // Safari loads the picture only when it is about to show.
    await page.getByRole('heading', { name: 'Entregas firmadas' }).scrollIntoViewIfNeeded();
    const signature = page.getByAltText(/^Firma de/);
    await expect(signature).toBeVisible();
    await signature.scrollIntoViewIfNeeded();
    await expect
      .poll(() => signature.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(600);
  });

  await test.step('ver cómo está la planta', async () => {
    const address = page.url();
    await page.getByRole('link', { name: 'Hoy' }).click();
    await expect(
      page.getByRole('heading', { name: '0 de 400 personas están al día' }),
    ).toBeVisible();
    await expectNoOverflow(page);
    if (test.info().project.name === 'computadora') {
      // The tasks fit in one line, also with the numbers of a big plant.
      const tasks = page.getByRole('region', { name: 'Por hacer' }).locator('div');
      expect(await tasks.evaluate((one) => one.scrollWidth - one.clientWidth)).toBe(0);
    }
    const missing = page.getByRole('link', { name: 'Falta equipo' });
    const count = Number((await missing.innerText()).replace(/\D/g, ''));
    expect(count).toBeGreaterThan(0);
    await missing.click();
    await expect(page.getByText(`${count} de 400 personas`)).toBeVisible();
    if (isMobile) {
      await page.getByRole('button', { name: 'Filtrar', exact: true }).click();
    }
    await page.getByLabel('Filtrar por puesto').selectOption({ label: 'Bodega' });
    await page.getByLabel('Buscar').fill('zzz');
    await expect(page.getByText('No hay nadie con ese dato.')).toBeVisible();
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await expect(page.getByRole('button', { name: 'Mostrar las 400 personas' })).toBeVisible();
    await page.getByRole('button', { name: 'Mostrar las 400 personas' }).click();
    await expect(page.getByText('1 a 50 de 400')).toBeVisible();
    // Nothing in the table is cut.
    const table = page.locator('.table');
    expect(await table.evaluate((one) => one.scrollWidth - one.clientWidth)).toBe(0);
    await page.goto(address);
  });

  await test.step('ver el carné', async () => {
    await page.getByRole('link', { name: 'Ver o imprimir' }).click();
    await expect(page.getByAltText('Código QR del carné')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Imprimir' })).toBeVisible();
    await expectNoOverflow(page);
  });

  expect(problems, `Errores en ${project.name}`).toEqual([]);
});
