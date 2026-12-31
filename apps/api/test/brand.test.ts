import { brandSchema } from '@radarepp/schema';
import type { NestExpressApplication } from '@nestjs/platform-express';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { testEnv } from './browser.js';
import { readPdf } from './pdf.js';
import { newPlant, type Plant } from './plant.js';

const owner = new pg.Client({ connectionString: inject('ownerUrl') });
let app: NestExpressApplication;

beforeAll(async () => {
  await owner.connect();
  app = await createApp(testEnv());
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await owner.end();
});

/** An invented one: a circle in the middle of nothing. */
const logo = (color: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><circle cx="300" cy="300" r="100" fill="${color}"/></svg>`,
    ),
  )
    .png()
    .toBuffer();

const put = ({ browser }: Plant, body: Buffer) => browser.send('/api/brand/logo', body, 'PUT');
const one = async ({ browser }: Plant) =>
  brandSchema.parse(await (await browser.send('/api/brand')).json());

test('what is printed carries the logo of the account, and only its own', async () => {
  const [plant, other] = [await newPlant(app, owner), await newPlant(app, owner)];
  const ana = await plant.person('Ana Mora', 'M');
  const luis = await other.person('Luis Araya', 'M');
  const report = async ({ browser }: Plant, id: string) =>
    readPdf(await browser.send(`/api/reports/people/${id}/pdf`));

  expect(await one(plant)).toEqual({ color: null, logoId: null });
  expect((await plant.browser.send('/api/brand/logo')).status).toBe(404);
  const before = await report(plant, ana);
  expect(before.images).toBe(0);
  expect(before.text).toContain('RadarEPP');

  expect((await put(plant, await logo('#1557d6'))).status).toBe(204);
  expect((await plant.browser.send('/api/brand', { color: '#1557d6' }, 'PUT')).status).toBe(204);
  const { color, logoId } = await one(plant);
  expect(color).toBe('#1557d6');
  expect(logoId).not.toBeNull();
  const kept = await plant.browser.send('/api/brand/logo');
  const { width, height, hasAlpha } = await sharp(Buffer.from(await kept.arrayBuffer())).metadata();
  // Without the empty space around it.
  expect([width, height].every((side) => side <= 204)).toBe(true);
  expect(hasAlpha).toBe(false);

  const after = await report(plant, ana);
  expect(after.images).toBe(1);
  expect(after.text).toContain('Planta Inventada');
  expect((await plant.browser.send('/api/reports/poster')).status).toBe(200);

  expect(await one(other)).toEqual({ color: null, logoId: null });
  expect((await report(other, luis)).images).toBe(0);

  expect((await plant.browser.send('/api/brand/logo', undefined, 'DELETE')).status).toBe(204);
  expect(await one(plant)).toEqual({ color: '#1557d6', logoId: null });
  expect((await report(plant, ana)).images).toBe(0);
});

test('a logo that is not one, or that paper would not show, is refused', async () => {
  const plant = await newPlant(app, owner);
  const refused = async (body: Buffer) => {
    const response = await put(plant, body);
    expect(response.status).toBe(409);
    return ((await response.json()) as { code: string }).code;
  };
  expect(await refused(await logo('#ffffff'))).toBe('LOGO_INVISIBLE');
  expect(await refused(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe(
    'IMAGE_REJECTED',
  );
  expect((await plant.browser.send('/api/brand', { color: 'red' }, 'PUT')).status).toBe(400);
  expect(await one(plant)).toEqual({ color: null, logoId: null });
});
