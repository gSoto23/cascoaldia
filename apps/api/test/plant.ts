import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';
import sharp from 'sharp';
import { expect } from 'vitest';
import { createManager } from '../src/db/seed.js';
import { Browser } from './browser.js';

/** A company with its manager inside, gloves by size, a helmet, and one position that needs both. */
export async function newPlant(app: NestExpressApplication, owner: pg.Client) {
  const id = randomUUID();
  const email = `${id}@planta-ejemplo.test`;
  const password = randomBytes(12).toString('hex');
  await owner.query('insert into companies (id, slug, name) values ($1, $2, $3)', [
    id,
    id,
    'Planta Inventada',
  ]);
  await createManager(drizzle(owner), { name: 'Karla Méndez', email, password, companyId: id });
  const browser = new Browser(await app.getUrl(), password, id);
  await browser.signIn(email);

  const create = async (path: string, body: unknown) => {
    const response = await browser.send(path, body);
    expect(response.status).toBe(201);
    return ((await response.json()) as { id: string }).id;
  };
  const tips = { doTip: '', dontTip: '' };
  const helmet = await create('/api/equipment', {
    ...tips,
    name: 'Casco',
    picture: 'helmet',
    lifeDays: 730,
    sized: false,
  });
  const gloves = await create('/api/equipment', {
    ...tips,
    name: 'Guantes',
    picture: 'gloves',
    lifeDays: 60,
    sized: true,
  });
  const position = await create('/api/positions', {
    name: 'Bodega',
    equipmentIds: [helmet, gloves],
  });
  let number = 199_990_000;
  return {
    id,
    email,
    browser,
    helmet,
    gloves,
    position,
    person: (name: string, size: string) =>
      create('/api/people', {
        idNumber: String(++number),
        name,
        positionId: position,
        sizes: size ? { gloves: size } : {},
        emergency: null,
      }),
    async deliver(personId: string, equipmentIds: string[]) {
      const response = await browser.send('/api/deliveries', {
        id: randomUUID(),
        personId,
        equipmentIds,
        signature: (await stroke()).toString('base64'),
      });
      expect(response.status).toBe(204);
    },
  };
}

export type Plant = Awaited<ReturnType<typeof newPlant>>;

const stroke = () =>
  sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="240"><path d="M80 150C200 20 260 220 380 90S560 160 620 60" fill="none" stroke="#000" stroke-width="6"/></svg>',
    ),
  )
    .png()
    .toBuffer();
