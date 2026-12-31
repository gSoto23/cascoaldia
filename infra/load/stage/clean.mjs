// Only what carries the mark of the test in its id and in its address.
import pg from 'pg';
const o = new pg.Client({ connectionString: process.env.OWNER_DATABASE_URL });
await o.connect();
const mark = `id::text like '10ad10ad-0000-4000-8000-%' and slug like 'carga-%'`;
if (process.env.FILES_BUCKET) {
  const { openFiles } = await import('/repo/apps/api/dist/files/files.service.js');
  const { ListObjectsV2Command, DeleteObjectsCommand } = await import('@aws-sdk/client-s3');
  const s3 = openFiles({
    region: process.env.FILES_REGION || 'us-east-1',
    endpoint: process.env.FILES_ENDPOINT ?? '',
    key: process.env.FILES_KEY ?? '',
    secret: process.env.FILES_SECRET ?? '',
  });
  let n = 0;
  for (;;) {
    const { Contents = [] } = await s3.send(
      new ListObjectsV2Command({
        Bucket: process.env.FILES_BUCKET,
        Prefix: '10ad10ad-0000-4000-8000-',
      }),
    );
    if (!Contents.length) break;
    if (Contents.some(({ Key }) => !Key.startsWith('10ad10ad-0000-4000-8000-')))
      throw new Error('unexpected key');
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: process.env.FILES_BUCKET,
        Delete: { Objects: Contents.map(({ Key }) => ({ Key })) },
      }),
    );
    n += Contents.length;
  }
  console.log('files removed', n);
}
await o.query('begin');
const u = await o.query(
  `delete from auth."user" where email like 'success+carga%@simulator.amazonses.com' and id in (select user_id from managers where company_id in (select id from companies where ${mark}))`,
);
const started = Date.now();
const c = await o.query(`delete from companies where ${mark}`);
if (c.rowCount > 30 || u.rowCount > 3) {
  await o.query('rollback');
  throw new Error('too many');
}
await o.query('commit');
console.log('users', u.rowCount, 'companies', c.rowCount, Date.now() - started, 'ms');
for (const t of [
  'people',
  'deliveries',
  'delivery_items',
  'induction_attempts',
  'gate_entries',
  'gate_phones',
])
  await o.query(`vacuum analyze ${t}`);
await o.end();
