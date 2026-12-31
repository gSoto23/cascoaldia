// Every table: how many rows are not of the test, and how many are.
import pg from 'pg';
const o = new pg.Client({ connectionString: process.env.OWNER_DATABASE_URL });
await o.connect();
const { rows } = await o.query(
  `select table_name t from information_schema.columns where table_schema = 'public' and column_name = 'company_id' order by 1`,
);
const tables = {};
for (const { t } of rows) {
  const r = await o.query(
    `select count(*) filter (where company_id::text not like '10ad10ad-%')::int a, count(*) filter (where company_id::text like '10ad10ad-%')::int b from "${t}"`,
  );
  tables[t] = [r.rows[0].a, r.rows[0].b];
}
const c = await o.query(
  `select count(*) filter (where id::text not like '10ad10ad-%')::int a, count(*) filter (where id::text like '10ad10ad-%')::int b from companies`,
);
tables.companies = [c.rows[0].a, c.rows[0].b];
const u = await o.query(
  `select count(*) filter (where email not like 'success+carga%')::int a, count(*) filter (where email like 'success+carga%')::int b from auth."user"`,
);
tables.users = [u.rows[0].a, u.rows[0].b];
const s = await o.query(
  process.env.SAVED === '1'
    ? `select count(*)::int n from gate_entries where company_id::text like '10ad10ad-%' and scanned_at > now() - interval '12 hours'`
    : 'select 0 n',
);
console.log(JSON.stringify({ tables, saved: s.rows[0].n }));
await o.end();
