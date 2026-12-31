import { expect, type Page, test } from '@playwright/test';
import { readyCourses } from '../src/ready-courses.js';
import { enterPassword, expectNoOverflow, newCompany, sign, watch } from './manager.js';

let company: Awaited<ReturnType<typeof newCompany>>;

test.beforeAll(async () => {
  company = await newCompany('Planta Inventada');
});

test.afterAll(() => company.remove());

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

/** Reads the two lessons, and answers with these options. */
async function takeCourse(page: Page, answers: string[]) {
  await expect(heading(page, 'Usá tu casco')).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(heading(page, 'Si suena la alarma')).toBeVisible();
  await page.getByRole('button', { name: 'Ir al examen' }).click();
  await answerExam(page, answers);
}

async function answerExam(page: Page, answers: string[], voiced = false) {
  for (const [i, answer] of answers.entries()) {
    const last = i === answers.length - 1;
    const next = page.getByRole('button', { name: last ? 'Entregar el examen' : 'Siguiente' });
    await expect(next).toBeDisabled();
    if (voiced) await expectVoice(page);
    await page.getByText(answer, { exact: true }).click();
    await expectNoOverflow(page);
    await next.click();
  }
}

/** Each step starts quiet, also after leaving another one while it played. */
async function expectVoice(page: Page) {
  const source = await page.locator('audio').getAttribute('src');
  const file = await page.request.get(source ?? '');
  expect(file.headers()['content-type']).toBe('audio/mpeg');
  await page.getByRole('button', { name: 'Escuchar' }).click();
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible();
}

/** One lesson and one question. */
async function writeCourse(page: Page) {
  await page.getByLabel('Título').fill('Antes de empezar');
  await page.getByLabel('Explicación').fill('Revisá el equipo.');
  await page.getByRole('button', { name: /Pregunta sin texto/ }).click();
  await page.getByLabel('Pregunta', { exact: true }).fill('¿Cómo se maneja?');
  await page.getByLabel('Opción 1', { exact: true }).fill('Despacio');
  await page.getByLabel('Opción 2', { exact: true }).fill('Rápido');
  await page.getByRole('button', { name: 'Publicar' }).click();
}

async function createPin(page: Page, pin: string) {
  await page.getByLabel('PIN nuevo').fill(pin);
  await page.getByLabel('Repetilo').fill(pin);
  await page.getByRole('button', { name: 'Crear mi PIN' }).click();
}

async function acceptTerms(page: Page) {
  await expect(heading(page, 'Antes de empezar')).toBeVisible();
  await expectNoOverflow(page);
  await page.getByLabel('Leí y acepto').check();
  await page.getByRole('button', { name: 'Entrar a mi perfil' }).click();
}

test('una persona no pasa, hace su inducción sola en su celular, recibe su equipo y pasa', async ({
  page,
  browser,
}) => {
  test.slow();
  const problems = watch(page);
  // The worker has another phone, without any session.
  const outside = await browser.newContext(test.info().project.use);
  const phone = await outside.newPage();
  const phoneProblems = watch(phone);

  await page.goto(company.at('/'));
  await enterPassword(page, company.email, company.password);
  await expect(page.getByRole('link', { name: 'Hoy' })).toBeVisible();

  await test.step('la encargada escribe la inducción', async () => {
    await page.goto(company.at('/ajustes/induccion/planta'));
    await page.getByLabel('Título').fill('Usá tu casco');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'A la lección 1 le falta el título o la explicación.',
    );
    await page.getByLabel('Explicación').fill('Protege tu cabeza de golpes.');
    await page.getByLabel('Qué hacer (opcional)').fill('Ajustalo bien.');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Agregar una lección' }).click();
    await page.getByLabel('Título').fill('Si suena la alarma');
    await page.getByLabel('Explicación').fill('Caminá al punto de reunión.');

    await page.getByRole('button', { name: /Pregunta sin texto/ }).click();
    const write = async (text: string, options: string[], right: number) => {
      await page.getByLabel('Pregunta', { exact: true }).fill(text);
      for (const [i, option] of options.entries()) {
        await page.getByLabel(`Opción ${i + 1}`, { exact: true }).fill(option);
      }
      await page.getByLabel(`La opción ${right} es la correcta`).check();
    };
    await write('¿Para qué sirve el casco?', ['Para el sol', 'Para los golpes'], 2);
    await page.getByRole('button', { name: 'Agregar una pregunta' }).click();
    await write('¿Qué hacés con la alarma?', ['Voy al punto de reunión', 'Sigo'], 1);
    await page.getByLabel('¿Cuántas de las 2').selectOption('2');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.getByText('Lecciones: 2. Preguntas: 2. Vale 365 días.')).toBeVisible();
  });

  await test.step('la persona nueva no pasa', async () => {
    await page.goto(company.at('/ajustes/equipo/nuevo'));
    await page.getByLabel('Nombre').fill('Casco');
    await page.getByLabel('¿Cada cuántos días se cambia?').fill('730');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, 'Equipo de protección')).toBeVisible();
    await page.goto(company.at('/ajustes/puestos/nuevo'));
    await page.getByLabel('Nombre del puesto').fill('Bodega');
    await page.getByRole('checkbox', { name: 'Casco' }).check();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, 'Puestos')).toBeVisible();
    await page.goto(company.at('/personal/nueva'));
    await page.getByLabel('Nombre completo').fill('Ana Inventada');
    await page.getByLabel('Cédula').fill('1-9999-0001');
    await page.getByLabel('Puesto').selectOption({ label: 'Bodega' });
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(page, 'Le falta: inducción y casco')).toBeVisible();
  });

  await test.step('la persona la hace sola, y necesita dos intentos', async () => {
    await page.getByRole('button', { name: 'Crear el enlace' }).click();
    const address = await page.getByLabel('Mandáselo solo a Ana Inventada').inputValue();
    await expectNoOverflow(page);
    await phone.goto(address);
    await expect(heading(phone, 'Hola, Ana')).toBeVisible();
    await expectNoOverflow(phone);
    await createPin(phone, '1234');
    await expect(phone.getByRole('alert')).toHaveText(
      'Ese PIN es muy fácil de adivinar. Probá con otro.',
    );
    await createPin(phone, '2580');
    await acceptTerms(phone);
    await expect(heading(phone, '¿A quién llamamos si te pasa algo?')).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByLabel('Nombre del contacto').fill('Rosa Mora, mamá');
    await phone.getByLabel('Teléfono del contacto').fill('0000-0001');
    await phone.getByRole('button', { name: 'Guardar' }).click();
    await expect(heading(phone, 'Agregá tu foto')).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Ahora no' }).click();
    await expect(heading(phone, 'Ana Inventada')).toBeVisible();
    await expect(phone.getByRole('img', { name: 'Código QR del carné' })).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Hacer la inducción' }).click();
    await takeCourse(phone, ['Para el sol', 'Voy al punto de reunión']);
    await expect(heading(phone, 'Todavía no')).toBeVisible();
    await expect(phone.getByRole('listitem')).toHaveText(['¿Para qué sirve el casco?']);
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Repasar las lecciones' }).click();
    await takeCourse(phone, ['Para los golpes', 'Voy al punto de reunión']);
    await expect(heading(phone, '¡Pasaste!')).toBeVisible();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Volver a mi perfil' }).click();
    await expect(phone.getByRole('button', { name: 'Hacer la inducción' })).toBeHidden();
  });

  await test.step('manda su foto, y la ve cuando la encargada la aprueba', async () => {
    await expect(phone.getByLabel('Agregar mi foto')).toBeHidden();
    await phone.getByRole('button', { name: 'Actualizar mis datos' }).click();
    await expectNoOverflow(phone);
    await phone.getByLabel('Agregar mi foto').setInputFiles('apps/web/public/icon-512.png');
    await expect(phone.getByText('Falta que tu administrador la apruebe')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Mandó esta foto')).toBeVisible();
    await expect(page.getByRole('link', { name: '0000-0001' })).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Usar esta foto' }).click();
    await expect(page.getByText('Mandó esta foto')).toBeHidden();
    await phone.reload();
    await expect(phone.getByRole('img', { name: 'Tu foto' })).toBeVisible();
  });

  await test.step('su celular la recuerda, y en otro entra con la cédula y el PIN', async () => {
    await phone.getByRole('button', { name: 'Salir de mi perfil' }).click();
    await phone.getByLabel('Cédula').fill('1-9999-0001');
    await phone.getByLabel('PIN').fill('1111');
    await phone.getByRole('button', { name: 'Entrar' }).click();
    await expect(phone.getByRole('alert')).toContainText('La cédula o el PIN no coinciden.');
    await expectNoOverflow(phone);
    await phone.getByLabel('PIN').fill('2580');
    await phone.getByRole('button', { name: 'Entrar' }).click();
    await expect(heading(phone, 'Ana Inventada')).toBeVisible();
    await phone.reload();
    await expect(heading(phone, 'Ana Inventada')).toBeVisible();
  });

  await test.step('con el equipo firmado, pasa', async () => {
    await page.reload();
    await expect(heading(page, 'Le falta: casco')).toBeVisible();
    await expect(page.getByText('No pasó: 1 de 2')).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Entregar equipo' }).click();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await sign(page);
    await page.getByRole('button', { name: 'Guardar entrega' }).click();
    await page.getByRole('link', { name: 'Ver el expediente' }).click();
    await expect(heading(page, 'Al día')).toBeVisible();
    await page.getByRole('link', { name: 'Hoy' }).click();
    await expect(heading(page, '1 de 1 personas están al día')).toBeVisible();
    await page.goBack();
  });

  await test.step('pide otro casco, y la encargada se lo entrega', async () => {
    const expediente = page.url();
    await phone.reload();
    await phone.getByRole('button', { name: 'Pedir otro: Casco' }).click();
    await phone.getByLabel('Se dañó').check();
    await expectNoOverflow(phone);
    await phone.getByRole('button', { name: 'Mandar la solicitud' }).click();
    await expect(phone.getByText('Ya lo pediste.')).toBeVisible();
    await expect(phone.getByRole('button', { name: 'Pedir otro: Casco' })).toBeHidden();

    await page.goto(company.at('/hoy'));
    await page.getByRole('link', { name: 'Piden reemplazo' }).click();
    await expect(heading(page, 'Piden reemplazo')).toBeVisible();
    await expect(page.getByText('Casco. Se dañó.')).toBeVisible();
    await expect(page.getByLabel('Casco', { exact: true })).toHaveValue('1');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'No aprobar: Casco de Ana Inventada' }).click();
    await page.getByRole('button', { name: 'No aprobar el cambio' }).click();
    await expect(heading(page, 'Piden reemplazo')).toBeHidden();
    await phone.reload();
    await expect(phone.getByText('No se aprobó el cambio.')).toBeVisible();

    await phone.getByRole('button', { name: 'Pedir otro: Casco' }).click();
    await phone.getByLabel('Se gastó').check();
    await phone.getByRole('button', { name: 'Mandar la solicitud' }).click();
    await expect(phone.getByText('Ya lo pediste.')).toBeVisible();
    await page.reload();
    await page.getByRole('link', { name: 'Entregar Casco a Ana Inventada' }).click();
    await expect(page.getByRole('checkbox')).toBeChecked();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await sign(page);
    await page.getByRole('button', { name: 'Guardar entrega' }).click();
    await expect(heading(page, 'Entregado')).toBeVisible();
    await phone.reload();
    await expect(phone.getByRole('button', { name: 'Pedir otro: Casco' })).toBeVisible();
    await page.goto(expediente);
  });

  await test.step('la encargada ve el examen y puede anularlo', async () => {
    await page.getByRole('link', { name: 'Ver el examen' }).first().click();
    await expect(heading(page, 'Pasó: 2 de 2')).toBeVisible();
    await expect(page.getByText('Para los golpes')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByLabel('¿Hubo un error').fill('La hizo otra persona');
    await page.getByRole('button', { name: 'Anular el examen' }).click();
    await expect(page.getByText('No cuenta: La hizo otra persona')).toBeVisible();
    await page.getByRole('link', { name: 'Volver' }).click();
    await expect(heading(page, 'Le falta: inducción')).toBeVisible();
  });

  await test.step('también se puede hacer en el celular de la encargada', async () => {
    await page.getByRole('button', { name: 'Hacer lo pendiente en este celular' }).click();
    await createPin(page, '1470');
    await page.getByRole('button', { name: 'Hacer la inducción' }).click();
    await takeCourse(page, ['Para los golpes', 'Voy al punto de reunión']);
    await page.getByRole('button', { name: 'Volver a mi perfil' }).click();
    await page.getByRole('link', { name: 'Volver al expediente' }).click();
    await expect(heading(page, 'Al día')).toBeVisible();
    // The new PIN closed the phone that used the previous one.
    await phone.reload();
    await expect(phone.getByText('Entrá otra vez con tu cédula y tu PIN.')).toBeVisible();
  });

  await test.step('un curso del puesto la detiene, y lo hace en su celular', async () => {
    const expediente = page.url();
    await page.goto(company.at('/ajustes/induccion'));
    await page.getByRole('link', { name: 'Agregar' }).click();
    await page.getByLabel('Nombre del curso').fill('Montacargas');
    await page.getByLabel('Obligatorio para entrar').check();
    await page.getByRole('checkbox', { name: 'Bodega' }).check();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Seguir con las lecciones' }).click();
    await writeCourse(page);
    await expectNoOverflow(page);
    await expect(page.getByText('Obligatorio para entrar. Lecciones: 1.')).toBeVisible();

    await page.goto(company.at('/hoy'));
    await expect(heading(page, '0 de 1 personas están al día')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cursos por hacer' })).toBeVisible();
    await expectNoOverflow(page);
    await page.goto(expediente);
    await expect(heading(page, 'Le falta: montacargas')).toBeVisible();
    await expectNoOverflow(page);

    await phone.getByLabel('Cédula').fill('1-9999-0001');
    await phone.getByLabel('PIN').fill('1470');
    await phone.getByRole('button', { name: 'Entrar' }).click();
    await phone.getByRole('button', { name: 'Hacer el curso: Montacargas' }).click();
    await phone.getByRole('button', { name: 'Ir al examen' }).click();
    await phone.getByText('Despacio', { exact: true }).click();
    await phone.getByRole('button', { name: 'Entregar el examen' }).click();
    await expect(phone.getByText('Montacargas vale hasta el')).toBeVisible();
    await phone.getByRole('button', { name: 'Volver a mi perfil' }).click();
    await expect(phone.getByRole('button', { name: 'Hacer el curso' })).toBeHidden();
    await expectNoOverflow(phone);
    await page.reload();
    await expect(heading(page, 'Al día')).toBeVisible();
  });

  await test.step('otro curso, asignado solo a ella, queda pendiente sin detenerla', async () => {
    const expediente = page.url();
    await page.goto(company.at('/ajustes/cursos/nuevo'));
    await page.getByLabel('Nombre del curso').fill('Primeros auxilios');
    await page.getByRole('button', { name: 'Seguir con las lecciones' }).click();
    await writeCourse(page);
    await expect(page.getByText('No detiene el ingreso. Lecciones: 1.')).toBeVisible();
    await page.goto(expediente);
    await page.getByLabel('Asignarle otro curso').selectOption({ label: 'Primeros auxilios' });
    await expect(page.getByRole('button', { name: 'Quitar: Primeros auxilios' })).toBeVisible();
    await expect(heading(page, 'Al día')).toBeVisible();
    await expectNoOverflow(page);
    await phone.reload();
    await expect(phone.getByRole('button', { name: /Primeros auxilios/ })).toBeVisible();
    await page.goto(company.at('/hoy'));
    await expect(heading(page, '1 de 1 personas están al día')).toBeVisible();
    // In words on a phone, and counted on a computer.
    const pending = page.getByText(/^(Por hacer: primeros auxilios|1 curso por hacer)$/);
    await expect(pending.filter({ visible: true })).toBeVisible();
  });

  await test.step('una capacitación lista se revisa, se publica y se hace con sus dibujos', async () => {
    const name = 'Peatones y montacargas';
    const course = readyCourses.find((one) => one.name === name)?.content;
    if (!course) throw new Error(`Missing ${name}`);
    await page.goto(company.at('/ajustes/cursos/nuevo'));
    await page.getByLabel('Nombre del curso').fill(name);
    await page.getByRole('checkbox', { name: 'Bodega' }).check();
    await page.getByRole('button', { name: 'Seguir con las lecciones' }).click();
    await page.getByRole('button', { name: `${name} Lecciones: 7` }).click();
    await expect(heading(page, 'Capacitaciones listas')).toBeHidden();
    await page.getByRole('button', { name: 'Cuidado con la parte de atrás' }).click();
    await expect(page.getByRole('radio', { name: 'Al girar' })).toBeChecked();
    const voiced = page.getByText('Esta lección se puede escuchar.');
    await expect(voiced).toBeVisible();
    const title = page.getByLabel('Título');
    await title.fill('Otra cosa');
    await expect(voiced).toBeHidden();
    await title.fill('Cuidado con la parte de atrás');
    await page.getByRole('button', { name: 'Vas a cruzar y viene' }).click();
    await expect(page.getByText('Esta pregunta se puede escuchar.')).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.getByText('Lecciones: 7. Preguntas: 6.')).toBeVisible();

    await phone.reload();
    await phone.getByRole('button', { name: `Hacer el curso: ${name}` }).click();
    for (const [index, lesson] of course.lessons.entries()) {
      await expect(heading(phone, lesson.title)).toBeVisible();
      await expect(phone.locator('.scene.situation > svg')).toBeVisible();
      await expectNoOverflow(phone);
      await expectVoice(phone);
      if (index === 0) {
        await phone.getByRole('button', { name: 'Pausar' }).click();
        await expect(phone.getByRole('button', { name: 'Escuchar' })).toBeVisible();
      }
      const last = index === course.lessons.length - 1;
      await phone.getByRole('button', { name: last ? 'Ir al examen' : 'Siguiente' }).click();
    }
    await answerExam(
      phone,
      course.questions.map(({ options, answer }) => options[answer] ?? ''),
      true,
    );
    await expect(phone.getByText(`${name} vale hasta el`)).toBeVisible();
    await expectNoOverflow(phone);
  });

  await outside.close();
  expect(problems).toEqual([]);
  expect(phoneProblems.filter((text) => !/401|409/.test(text))).toEqual([]);
});
