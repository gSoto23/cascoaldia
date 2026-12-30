// Many people scanning at the same time: `npm run load`. It starts its own containers with the
// memory of stage, fills them with invented data and removes them at the end. `--keep` leaves them.
// `CPUS=0.5` leaves the application and the database half a processor each.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { migrate } from '../../apps/api/dist/db/migrate.js';
import { exampleCourse } from '../../apps/api/dist/db/seed-course.js';
import { createManager } from '../../apps/api/dist/db/seed.js';

const COMPANIES = 200;
const PHONES = 4;
/** The first one is a big plant, and the rest share what is left of 100 000. */
const BIG = 5000;
const REST = Math.ceil((100_000 - BIG) / (COMPANIES - 1));

const API = 'http://127.0.0.1:18300';
const database = (role) => `postgres://${role}:load@127.0.0.1:18432/radarepp`;
const password = randomBytes(12).toString('hex');
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function compose(...args) {
  const { status } = spawnSync(
    'docker',
    ['compose', '--progress', 'quiet', '-f', 'infra/load/compose.yaml', ...args],
    {
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  if (status !== 0) throw new Error(`docker compose ${args.join(' ')} failed`);
}

async function fill(owner) {
  await owner.query(`
    insert into companies (id, name, slug)
      select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
        'Planta Inventada ' || n, 'planta-' || n
      from generate_series(1, ${COMPANIES}) n;
    insert into equipment (company_id, name, picture, life_days, do_tip, dont_tip)
      select c.id, e.name, e.picture, 180, '', '' from companies c, (values ('Casco', 'helmet'),
        ('Lentes', 'glasses'), ('Guantes', 'gloves'), ('Zapatos', 'shoes'), ('Tapones', 'earplugs'),
        ('Chaleco', 'vest')) e (name, picture);
    insert into positions (company_id, name)
      select c.id, p from companies c, unnest('{Bodega,Mantenimiento,Montacarguista,Operario}'::text[]) p;
    insert into position_equipment (company_id, position_id, equipment_id)
      select company_id, position_id, equipment_id from (select p.company_id, p.id position_id,
        e.id equipment_id, row_number() over (partition by p.id order by e.name) n
        from positions p join equipment e using (company_id)) x where n <= 4;
    insert into people (company_id, employee_number, name, position_id, badge_code, kind)
      select c.id, (100000000 + n)::text,
        (array['Ana','Luis','Óscar','Sofía','Andrés','Karla','Marco','Paola'])[1 + n % 8] || ' ' ||
        (array['Rojas','Araya','Quesada','Brenes','Vargas','Solano','Mora'])[1 + n % 7] || ' ' || n,
        (array(select id from positions p where p.company_id = c.id order by name))[1 + n % 4],
        translate(encode(decode(md5(c.id::text || n), 'hex'), 'base64'), '+/=', '-_'),
        case when n % 10 = 0 then 'contractor' else 'plant' end
      from companies c, generate_series(1, case c.slug when 'planta-1' then ${BIG} else ${REST} end) n;
    -- Two times each, the second one valid. One of every 25 has nothing in force.
    insert into deliveries (id, company_id, person_id, delivered_on, delivered_by, signature, created_at)
      select gen_random_uuid(), company_id, p.id, current_date - turn * 100, 'Persona Inventada', 'x',
        now() - turn * interval '100 days'
      from people p, generate_series(1, 2) turn;
    insert into delivery_items (company_id, delivery_id, equipment_id, name, expires_on)
      select d.company_id, d.id, e.id, e.name, case when p.employee_number::int % 25 = 0
        then current_date - 1 else d.delivered_on + 180 end
      from deliveries d join people p on p.id = d.person_id
      join position_equipment n on n.position_id = p.position_id
      join equipment e on e.id = n.equipment_id;
    insert into contractors (company_id, name, legal_id, contact_name, contact_email, contact_phone)
      select c.id, 'Contratista ' || n, '', 'Persona Inventada', 'x@contratista.test', ''
      from companies c, generate_series(1, 10) n;
    insert into contractor_workers
        (company_id, contractor_id, name, job, person_id, starts_on, ends_on, authorized_by)
      select p.company_id, (array(select id from contractors c where c.company_id = p.company_id
        order by name))[1 + (p.employee_number::int / 10) % 10], p.name, 'Soldador', p.id,
        current_date - 30, current_date + 60, 'Persona Inventada'
      from people p where kind = 'contractor';`);
  await owner.query(
    `insert into course_versions (company_id, audience, number, content, published_by)
      select id, 'plant', 1, $1, 'Persona Inventada' from companies`,
    [exampleCourse],
  );
  await owner.query(`
    insert into induction_attempts
        (id, company_id, person_id, version_id, answers, correct, taken_on, expires_on)
      select gen_random_uuid(), p.company_id, p.id, v.id, '{}', 5, current_date, current_date + 300
      from people p join course_versions v using (company_id);`);
  const phones = Array.from({ length: COMPANIES * PHONES }, (_, n) => {
    const secret = randomBytes(32).toString('base64url');
    const company = Math.floor(n / PHONES) + 1;
    return {
      company,
      token: `${id(company)}.${secret}`,
      hash: createHash('sha256').update(secret).digest('hex'),
    };
  });
  await owner.query(
    `insert into gate_phones (company_id, name, token_hash, expires_at, connected_at, created_by)
      select c, 'Estación', h, now(), now(), 'Persona Inventada' from unnest($1::uuid[], $2::text[]) t (c, h)`,
    [phones.map((phone) => id(phone.company)), phones.map((phone) => phone.hash)],
  );
  // Ten days of entries.
  await owner.query(`
    insert into gate_entries
        (id, company_id, phone_id, person_id, passed, reasons, scanned_at, list_made_at)
      select gen_random_uuid(), p.company_id, (select id from gate_phones g
        where g.company_id = p.company_id limit 1), p.id, true, '[]', now() - d * interval '1 day',
        now() - d * interval '1 day'
      from people p, generate_series(1, 10) d;`);
  await owner.query('vacuum analyze');
  return phones;
}

const call = async (path, { token, cookie, body } = {}) => {
  const started = performance.now();
  const response = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(token && { 'x-link': token }),
      ...(cookie && { cookie }),
      ...(body && { 'content-type': 'application/json' }),
    },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => undefined);
  const size = response ? (await response.arrayBuffer()).byteLength : 0;
  return { status: response?.status ?? 0, ms: performance.now() - started, size };
};

const at = (sorted, part) => Math.round(sorted[Math.ceil(sorted.length * part) - 1] ?? 0);

/** Takes them from the front, and never has more than `together` waiting. */
async function run(name, together, calls) {
  const started = performance.now();
  const answers = [];
  const queue = calls.values();
  await Promise.all(
    Array.from({ length: together }, async () => {
      for (const one of queue) answers.push(await one());
    }),
  );
  const seconds = (performance.now() - started) / 1000;
  const times = answers.map(({ ms }) => ms).sort((a, b) => a - b);
  const failed = answers.filter(({ status }) => status < 200 || status > 299);
  console.log(
    `${name}: ${answers.length} in ${seconds.toFixed(1)} s, ${Math.round(answers.length / seconds)}/s, ` +
      `half ${at(times, 0.5)} ms, 95% ${at(times, 0.95)} ms, worst ${at(times, 1)} ms, ` +
      `${Math.round((answers[0]?.size ?? 0) / 1024)} KB, failed ${failed.length}` +
      (failed.length > 0
        ? ` (${[...new Set(failed.map(({ status }) => status))].join(', ')})`
        : ''),
  );
  return failed.length;
}

const entry = (personId, passed = true) => ({
  id: randomUUID(),
  personId,
  passed,
  reasons: passed ? [] : [{ code: 'equipment_expired', name: 'Casco' }],
  scannedAt: new Date().toISOString(),
  listMadeAt: new Date().toISOString(),
});

async function cookieOf(company) {
  const response = await fetch(`${API}/planta-${company}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: {
      origin: API,
      'content-type': 'application/json',
      'x-forwarded-for': `10.0.0.${company}`,
    },
    body: JSON.stringify({ email: `persona${company}@inventada.test`, password }),
  });
  if (!response.ok) throw new Error(`Sign in answered ${response.status}`);
  return response.headers
    .getSetCookie()
    .map((one) => one.split(';')[0])
    .join('; ');
}

async function measure(owner, phones) {
  const { rows } = await owner.query(
    'select company_id company, array_agg(id) people from people group by 1',
  );
  const people = new Map(rows.map((row) => [row.company, row.people]));
  const gate = (phone, path) => `/planta-${phone.company}/api/gate-access/${path}`;
  const sent = [];
  const scan = (phone, n, times = 1) => {
    const all = people.get(id(phone.company));
    const one = entry(all[n % all.length], n % 25 !== 0);
    sent.push(one.id);
    return Array.from(
      { length: times },
      () => () => call(gate(phone, 'entries'), { token: phone.token, body: { entries: [one] } }),
    );
  };
  const list = (phone) => () => call(gate(phone, 'list'), { token: phone.token });
  const big = phones.filter((phone) => phone.company === 1);
  let failed = 0;

  // One by one, to know what each thing costs when nobody else asks.
  failed += await run('list, 500 people', 1, phones.slice(400, 410).map(list));
  failed += await run('list, 5000 people', 1, [...big, ...big].map(list));

  for (const together of [50, 200, 800]) {
    const scans = Array.from({ length: 4000 }, (_, n) => scan(phones[n % phones.length], n)).flat();
    failed += await run(`scans, ${together} at once`, together, scans);
  }
  // The answer got lost and the phone sends it again, both at the same time.
  failed += await run(
    'the same scan three times',
    300,
    phones.flatMap((one, n) => scan(one, n + 1, 3)),
  );
  failed += await run(
    'one plant with 5000 people, 100 scans at once',
    100,
    Array.from({ length: 2000 }, (_, n) => scan(big[n % big.length], n)).flat(),
  );
  // Without signal for a whole day, and then everything arrives together.
  const kept = phones.slice(0, 100).map((phone) => {
    const all = people.get(id(phone.company));
    const entries = Array.from({ length: 200 }, (_, n) => entry(all[n % all.length]));
    sent.push(...entries.map((one) => one.id));
    return () => call(gate(phone, 'entries'), { token: phone.token, body: { entries } });
  });
  failed += await run('100 phones send 200 scans each', 100, kept);
  failed += await run('every phone asks for its list, 50 at once', 50, phones.map(list));

  const cookies = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(cookieOf));
  const screens = [
    'people',
    'people?view=pending&size=10',
    'people?search=sofia',
    'people/badges',
    'orders?days=30',
    'entries',
    'reports/people?search=sofia',
  ];
  for (const screen of screens) {
    const open = (n) => () => call(`/planta-${n + 1}/api/${screen}`, { cookie: cookies[n] });
    failed += await run(`${screen}, 5000 people`, 1, [0, 0, 0].map(open));
    failed += await run(
      `${screen}, 500 people, 9 at once`,
      9,
      Array.from({ length: 45 }, (_, n) => open(1 + (n % 9))),
    );
  }
  // A shift change: people scan while the lists are renewed and managers work.
  let more = true;
  const others = Array.from({ length: 12 }, async (_, n) => {
    for (let i = n; more; i += 12) {
      const manager = i % 10;
      if (n < 8) await list(phones[i % phones.length])();
      else await call(`/planta-${manager + 1}/api/${screens[0]}`, { cookie: cookies[manager] });
    }
  });
  const scans = Array.from({ length: 4000 }, (_, n) => scan(phones[n % phones.length], n)).flat();
  failed += await run('scans, 200 at once, with lists and screens', 200, scans);
  more = false;
  await Promise.all(others);

  const saved = await owner.query('select count(*)::int n from gate_entries where id = any($1)', [
    sent,
  ]);
  console.log(`saved ${saved.rows[0].n} of ${sent.length} scans`);
  if (failed > 0 || saved.rows[0].n !== sent.length) process.exitCode = 1;
}

compose('down', '--volumes');
compose('up', '--detach', '--wait', 'db', 'mail');
const owner = new pg.Client({ connectionString: database('radarepp_owner') });
try {
  await migrate(
    database('radarepp_owner'),
    ['app', 'auth', 'admin'].map((r) => database(`radarepp_${r}`)),
  );
  await owner.connect();
  const phones = await fill(owner);
  for (let company = 1; company <= 10; company++) {
    const email = `persona${company}@inventada.test`;
    await createManager(drizzle(owner), {
      name: 'Persona Inventada',
      email,
      password,
      companyId: id(company),
    });
  }
  compose('up', '--detach', '--wait', '--build', 'api');
  await measure(owner, phones);
} finally {
  await owner.end();
  if (!process.argv.includes('--keep')) compose('down', '--volumes');
}
