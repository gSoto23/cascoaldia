// Runs inside the image of the API, with the owner connection. Everything in one transaction.
import { createHash, randomBytes } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { exampleCourse } from '/repo/apps/api/dist/db/seed-course.js';
import { createManager } from '/repo/apps/api/dist/db/seed.js';
const COMPANIES = 30,
  PHONES = 27,
  BIG = 5000,
  REST = 500;
const id = (n) => `10ad10ad-0000-4000-8000-${String(n).padStart(12, '0')}`;
const owner = new pg.Client({ connectionString: process.env.OWNER_DATABASE_URL });
await owner.connect();
try {
  await owner.query('begin');
  const before = await owner.query('select count(*)::int n from companies');
  await owner.query(`create temp table mine on commit drop as
    select ('10ad10ad-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid id, 'carga-' || n slug, n num from generate_series(1, ${COMPANIES}) n`);
  await owner.query(`
    insert into companies (id, name, slug) select id, 'Carga Inventada ' || num, slug from mine;
    insert into equipment (company_id, name, picture, life_days, do_tip, dont_tip)
      select c.id, e.name, e.picture, 180, '', '' from mine c, (values ('Casco', 'helmet'),
        ('Lentes', 'glasses'), ('Guantes', 'gloves'), ('Zapatos', 'shoes')) e (name, picture);
    insert into positions (company_id, name)
      select c.id, p from mine c, unnest('{Bodega,Mantenimiento,Montacarguista,Operario}'::text[]) p;
    insert into position_equipment (company_id, position_id, equipment_id)
      select p.company_id, p.id, e.id from positions p join equipment e using (company_id) join mine m on m.id = p.company_id;
    insert into people (company_id, employee_number, name, position_id, badge_code, kind)
      select c.id, (100000000 + n)::text,
        (array['Ana','Luis','Óscar','Sofía','Andrés','Karla','Marco','Paola'])[1 + n % 8] || ' ' ||
        (array['Rojas','Araya','Quesada','Brenes','Vargas','Solano','Mora'])[1 + n % 7] || ' ' || n,
        (array(select id from positions p where p.company_id = c.id order by name))[1 + n % 4],
        translate(encode(decode(md5(c.id::text || n), 'hex'), 'base64'), '+/=', '-_'), 'plant'
      from mine c, generate_series(1, case c.num when 1 then ${BIG} else ${REST} end) n;
    insert into deliveries (id, company_id, person_id, delivered_on, delivered_by, signature, created_at)
      select gen_random_uuid(), p.company_id, p.id, current_date - turn * 100, 'Persona Inventada', 'x', now() - turn * interval '100 days'
      from people p join mine m on m.id = p.company_id, generate_series(1, 2) turn;
    insert into delivery_items (company_id, delivery_id, equipment_id, name, expires_on)
      select d.company_id, d.id, e.id, e.name, d.delivered_on + 180
      from deliveries d join mine m on m.id = d.company_id join people p on p.id = d.person_id
      join position_equipment n on n.position_id = p.position_id join equipment e on e.id = n.equipment_id;`);
  await owner.query(
    `insert into course_versions (company_id, audience, number, content, published_by)
      select id, 'plant', 1, $1, 'Persona Inventada' from mine`,
    [exampleCourse],
  );
  await owner.query(`insert into induction_attempts
        (id, company_id, person_id, version_id, answers, correct, taken_on, expires_on)
      select gen_random_uuid(), p.company_id, p.id, v.id, '{}', 5, current_date, current_date + 300
      from people p join mine m on m.id = p.company_id join course_versions v on v.company_id = p.company_id`);
  const phones = Array.from({ length: COMPANIES * PHONES }, (_, n) => {
    const secret = randomBytes(32).toString('base64url');
    const company = (n % COMPANIES) + 1;
    return {
      company,
      token: `${id(company)}.${secret}`,
      hash: createHash('sha256').update(secret).digest('hex'),
    };
  });
  await owner.query(
    `insert into gate_phones (company_id, name, token_hash, expires_at, connected_at, created_by)
      select c, 'Estación', h, now(), now(), 'Persona Inventada' from unnest($1::uuid[], $2::text[]) t (c, h)`,
    [phones.map((p) => id(p.company)), phones.map((p) => p.hash)],
  );
  await owner.query(`insert into gate_entries (id, company_id, phone_id, person_id, passed, reasons, scanned_at, list_made_at)
      select gen_random_uuid(), p.company_id, (select id from gate_phones g where g.company_id = p.company_id limit 1), p.id, true, '[]',
        now() - d * interval '1 day', now() - d * interval '1 day'
      from people p join mine m on m.id = p.company_id, generate_series(1, 5) d`);
  const { rows } = await owner.query(
    'select company_id company, array_agg(id) people from people where company_id in (select id from mine) group by 1',
  );
  // Adding a manager opens its own transaction.
  await owner.query('commit');
  const password = randomBytes(18).toString('hex');
  const managers = [];
  for (const n of [1, 2, 3]) {
    // An address that Amazon keeps for tests: nothing can reach a person.
    const email = `success+carga${n}@simulator.amazonses.com`;
    await createManager(drizzle(owner), {
      name: 'Persona Inventada',
      email,
      password,
      companyId: id(n),
    });
    managers.push({ company: n, email, password });
  }
  for (const t of [
    'people',
    'deliveries',
    'delivery_items',
    'induction_attempts',
    'gate_entries',
    'gate_phones',
  ])
    await owner.query(`analyze ${t}`);
  console.error(
    `companies before ${before.rows[0].n}, added ${COMPANIES}, people ${rows.reduce((s, r) => s + r.people.length, 0)}`,
  );
  console.log(
    JSON.stringify({
      phones: phones.map(({ company, token }) => ({ company, token })),
      managers,
      people: Object.fromEntries(rows.map((r) => [Number(r.company.slice(-12)), r.people])),
    }),
  );
} catch (error) {
  await owner.query('rollback').catch(() => {});
  console.error('FILL FAILED', error.message);
  process.exitCode = 1;
} finally {
  await owner.end();
}
