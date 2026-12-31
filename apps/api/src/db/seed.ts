import { hashPassword } from 'better-auth/crypto';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { type Role, usualSizes } from '@radarepp/schema';
import pg from 'pg';
import { and, eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { account, administrators, companies, managers, user } from '../access/schema.js';
import { contractors, contractorWorkers } from '../contractors/schema.js';
import { equipment, positionEquipment, positions } from '../equipment/schema.js';
import { courseVersions } from '../induction/schema.js';
import { people } from '../people/schema.js';
import { addDays, today } from '../today.js';
import { exampleCourse } from './seed-course.js';

export const plants = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Planta Ejemplo', slug: 'planta-ejemplo' },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Planta Demostración',
    slug: 'planta-demostracion',
  },
] as const;

/** Invented data for local work. Running it again changes nothing. */
export async function seed(ownerUrl: string, password: string): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const db = drizzle(client);
    await db
      .insert(companies)
      .values([...plants])
      .onConflictDoNothing();
    for (const plant of plants) {
      await seedPlant(db, plant.id);
      await seedContractor(db, plant.id);
      await seedCourse(db, plant.id);
    }
    await createManager(db, {
      name: 'Karla Méndez',
      email: 'encargada@planta-ejemplo.test',
      password,
      companyId: plants[0].id,
    });
    await createManager(db, {
      name: 'Rosa Inventada',
      email: 'bodega@planta-ejemplo.test',
      password,
      companyId: plants[0].id,
      role: 'warehouse',
    });
    await createManager(db, {
      name: 'Marco Solano',
      email: 'encargado@planta-demostracion.test',
      password,
      companyId: plants[1].id,
    });
    await createManager(db, {
      name: 'Administración',
      email: 'administracion@radarepp.test',
      password,
      administrator: true,
    });
  } finally {
    await client.end();
  }
}

/** Runs the platform. Only from here, with the owner connection: no route can do it. */
export async function addAdministrator(
  ownerUrl: string,
  person: { name: string; email: string },
): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const created = await createManager(drizzle(client), { ...person, administrator: true });
    if (!created)
      throw new Error('That email already has access, so it was not made administrator');
  } finally {
    await client.end();
  }
}

// The lives are examples: each company sets its own.
const catalog = [
  [
    'Casco',
    'helmet',
    730,
    'Ajustá la rueda hasta que no se mueva.',
    'Si recibió un golpe, no lo usés: se cambia.',
  ],
  ['Lentes', 'glasses', 180, 'Usalos en toda la planta.', 'Rayados no sirven: pedí otros.'],
  [
    'Guantes',
    'gloves',
    60,
    'Revisá que no tengan cortes.',
    'No los usés cerca de partes que giran.',
  ],
  ['Zapatos', 'shoes', 365, 'Van amarrados siempre.', 'No sigás con la suela despegada: avisá.'],
  [
    'Tapones',
    'earplugs',
    45,
    'Con las manos limpias, enrollalos, metelos y esperá a que se expandan.',
    'No los toqués con las manos sucias.',
  ],
  ['Chaleco', 'vest', 180, 'Va por encima de toda la ropa.', 'No lo dejés abierto.'],
] as const;

const needs: Record<string, string[]> = {
  'Operario de producción': ['Lentes', 'Guantes', 'Zapatos', 'Tapones'],
  Montacarguista: ['Casco', 'Zapatos', 'Chaleco'],
  Mantenimiento: ['Casco', 'Lentes', 'Guantes', 'Zapatos'],
  Bodega: ['Casco', 'Guantes', 'Zapatos', 'Chaleco'],
};

const staff = [
  ['199990101', 'Daniela Rojas Mora', 'Operario de producción', { gloves: 'M', shoes: '37' }],
  ['199990102', 'Luis Araya Vega', 'Montacarguista', { clothes: 'XL', shoes: '43' }],
  ['199990103', 'Andrés Quesada Soto', 'Mantenimiento', { gloves: 'L', shoes: '41' }],
  ['199990104', 'Sofía Brenes Castro', 'Bodega', { clothes: 'S', gloves: 'S', shoes: '36' }],
] as const;

/** Only for an empty plant, so what someone changed while trying it stays. */
async function seedPlant(db: NodePgDatabase, companyId: string): Promise<void> {
  if ((await db.$count(positions, eq(positions.companyId, companyId))) > 0) return;
  const items = await db
    .insert(equipment)
    .values(
      catalog.map(([name, picture, lifeDays, doTip, dontTip]) => ({
        companyId,
        name,
        picture,
        lifeDays,
        sized: picture in usualSizes,
        doTip,
        dontTip,
      })),
    )
    .returning();
  const jobs = await db
    .insert(positions)
    .values(Object.keys(needs).map((name) => ({ companyId, name })))
    .returning();
  await db
    .insert(positionEquipment)
    .values(
      jobs.flatMap((job) =>
        items
          .filter((item) => needs[job.name]?.includes(item.name))
          .map((item) => ({ companyId, positionId: job.id, equipmentId: item.id })),
      ),
    );
  await db.insert(people).values(
    staff.map(([idNumber, name, position, sizes]) => ({
      companyId,
      idNumber,
      name,
      sizes,
      positionId: jobs.find((job) => job.name === position)?.id ?? '',
      badgeCode: randomBytes(16).toString('base64url'),
    })),
  );
}

/** Has no documents yet, so nobody of it passes until someone uploads them. */
async function seedContractor(db: NodePgDatabase, companyId: string): Promise<void> {
  if ((await db.$count(contractors, eq(contractors.companyId, companyId))) > 0) return;
  const [position] = await db
    .select({ id: positions.id })
    .from(positions)
    .where(and(eq(positions.companyId, companyId), eq(positions.name, 'Mantenimiento')));
  if (!position) return;
  const [contractor] = await db
    .insert(contractors)
    .values({
      companyId,
      name: 'Taller Ejemplo',
      legalId: '',
      contactName: 'Persona Inventada',
      contactEmail: 'contacto@taller-ejemplo.test',
      contactPhone: '',
      requirements: ['work_risk', 'liability'],
    })
    .returning();
  const [person] = await db
    .insert(people)
    .values({
      companyId,
      kind: 'contractor',
      idNumber: '199990201',
      name: 'Esteban Vargas Cruz',
      positionId: position.id,
      badgeCode: randomBytes(16).toString('base64url'),
    })
    .returning();
  if (!contractor || !person) return;
  const worker = { companyId, contractorId: contractor.id, job: 'Soldador' };
  await db.insert(contractorWorkers).values([
    {
      ...worker,
      idNumber: person.idNumber,
      name: person.name,
      personId: person.id,
      startsOn: today(),
      endsOn: addDays(today(), 90),
      areas: 'Taller',
      authorizedBy: 'Karla Méndez',
    },
    { ...worker, idNumber: '199990202', name: 'Paola Jiménez Mora' },
  ]);
}

async function seedCourse(db: NodePgDatabase, companyId: string): Promise<void> {
  if ((await db.$count(courseVersions, eq(courseVersions.companyId, companyId))) > 0) return;
  await db.insert(courseVersions).values({
    companyId,
    audience: 'plant',
    number: 1,
    content: exampleCourse,
    publishedBy: 'Karla Méndez',
  });
}

interface NewManager {
  name: string;
  email: string;
  /** Without one, the person asks for a link in the entrance. */
  password?: string;
  companyId?: string;
  role?: Role;
  administrator?: boolean;
}

/** Needs the owner connection. Does nothing, and says so, when the email already exists. */
export async function createManager(
  db: NodePgDatabase,
  { name, email, password, companyId, role, administrator }: NewManager,
): Promise<boolean> {
  const hash = password && (await hashPassword(password));
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(user)
      .values({ name, email, emailVerified: true })
      .onConflictDoNothing()
      .returning();
    if (!created) return false;
    if (hash) {
      await tx.insert(account).values({
        userId: created.id,
        accountId: created.id,
        providerId: 'credential',
        password: hash,
      });
    }
    if (administrator) await tx.insert(administrators).values({ userId: created.id });
    if (companyId) await tx.insert(managers).values({ userId: created.id, companyId, role });
    return true;
  });
}
