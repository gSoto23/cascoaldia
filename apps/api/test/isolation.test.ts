import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest';

/**
 * One company must never reach another one's rows, even when the code forgets a filter.
 * Everything here goes through the role the API uses, with plain SQL and no `where`.
 */
const A = 'aaaaaaaa-0000-4000-8000-000000000000';
const B = 'bbbbbbbb-0000-4000-8000-000000000000';

/** Rows for one company, in insertion order. A new table without an entry fails the suite. */
const rows: Record<string, (company: string) => Record<string, unknown>> = {
  companies: (company) => ({ id: company, name: `Empresa ${company[0] ?? ''}` }),
  managers: (company) => ({ company_id: company, user_id: person(company) }),
};

const tables = Object.keys(rows);

/** One invented person per company, with the same id. */
const person = (company: string): string => company;

const owner = new pg.Client({ connectionString: inject('ownerUrl') });
const app = new pg.Client({ connectionString: inject('appUrl') });

const companyColumn = (table: string): string => (table === 'companies' ? 'id' : 'company_id');

async function insert(client: pg.Client, table: string, row: Record<string, unknown>) {
  const columns = Object.keys(row);
  const values = columns.map((_, i) => `$${i + 1}`);
  await client.query(
    `insert into ${table} (${columns.join(', ')}) values (${values.join(', ')})`,
    Object.values(row),
  );
}

/** Runs as company A and always rolls back. */
async function asCompanyA<T>(work: () => Promise<T>): Promise<T> {
  await app.query('begin');
  try {
    await app.query(`select set_config('app.company_id', $1, true)`, [A]);
    return await work();
  } finally {
    await app.query('rollback');
  }
}

beforeAll(async () => {
  await Promise.all([owner.connect(), app.connect()]);
  for (const company of [A, B]) {
    await owner.query(
      `insert into auth.user (id, name, email) values ($1, 'Persona Inventada', $2)`,
      [company, `${company}@example.test`],
    );
    for (const [table, row] of Object.entries(rows)) await insert(owner, table, row(company));
  }
});

afterAll(async () => {
  await owner.query('delete from companies where id = any($1)', [[A, B]]);
  await owner.query('delete from auth.user where id = any($1)', [[A, B]]);
  await Promise.all([owner.end(), app.end()]);
});

test('the API role cannot skip row level security', async () => {
  const { rows: roles } = await app.query(
    `select rolsuper, rolbypassrls, rolcreaterole,
       (select count(*)::int from pg_class where relowner = r.oid) as owned,
       (select count(*)::int from pg_auth_members where member = r.oid) as memberships
     from pg_roles r where rolname = current_user`,
  );
  expect(roles).toEqual([
    { rolsuper: false, rolbypassrls: false, rolcreaterole: false, owned: 0, memberships: 0 },
  ]);
});

test('every table in the database is protected and covered here', async () => {
  const { rows: found } = await owner.query<{ name: string; protected: boolean }>(
    `select relname as name, relrowsecurity as protected from pg_class
     where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') order by 1`,
  );
  expect(found).toEqual([...tables].sort().map((name) => ({ name, protected: true })));
});

describe.each(tables)('%s', (table) => {
  const column = companyColumn(table);

  test('shows nothing without a company', async () => {
    expect((await app.query(`select * from ${table}`)).rowCount).toBe(0);
  });

  test('shows only the rows of the current company', async () => {
    const { rows: seen } = await asCompanyA(() =>
      app.query(`select ${column} as id from ${table}`),
    );
    expect(seen).toEqual([{ id: A }]);
  });

  test('cannot change or delete the rows of another company', async () => {
    for (const statement of [
      `update ${table} set ${column} = ${column} where ${column} = '${B}'`,
      `delete from ${table} where ${column} = '${B}'`,
    ]) {
      // Zero rows, or no right to run it at all: both keep the other company safe.
      const touched = await asCompanyA(() => app.query(statement)).then(
        (result) => result.rowCount,
        (error: unknown) => (error as pg.DatabaseError).code,
      );
      expect([0, '42501']).toContain(touched);
    }
  });

  test('cannot write rows for another company', async () => {
    const other = 'cccccccc-0000-4000-8000-000000000000';
    const row = rows[table]?.(other) ?? {};
    await expect(asCompanyA(() => insert(app, table, row))).rejects.toMatchObject({
      code: '42501',
    });
  });
});

test('company data and access data stay apart', async () => {
  const denied = { code: '42501' };
  await expect(app.query('select * from auth.user')).rejects.toMatchObject(denied);

  const auth = new pg.Client({ connectionString: inject('authUrl') });
  await auth.connect();
  await expect(auth.query('select * from companies')).rejects.toMatchObject(denied);
  await expect(auth.query('delete from managers')).rejects.toMatchObject(denied);
  await auth.end();
});

test('the company does not leak to the next query of the same connection', async () => {
  await asCompanyA(() => app.query('select 1'));
  expect((await app.query('select * from companies')).rowCount).toBe(0);
});
