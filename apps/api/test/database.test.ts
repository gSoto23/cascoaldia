import pg from 'pg';
import { expect, inject, test } from 'vitest';
import { createApp } from '../src/app.js';
import { Browser, testEnv } from './browser.js';

test('the server survives when the database cuts its connections', async () => {
  const env = testEnv();
  const name = `cut ${process.pid}`;
  // Its own name, because other tests use the same database at the same time.
  const app = await createApp({
    ...env,
    APP_DATABASE_URL: `${env.APP_DATABASE_URL}?application_name=${encodeURIComponent(name)}`,
  });
  await app.listen(0, '127.0.0.1');
  const owner = new pg.Client({ connectionString: inject('ownerUrl') });
  await owner.connect();
  try {
    const browser = new Browser(await app.getUrl(), '');
    expect((await browser.send('/api/health')).status).toBe(200);
    const { rows } = await owner.query<{ pid: number }>(
      'select pid from pg_stat_activity where application_name = $1',
      [name],
    );
    expect(rows).not.toHaveLength(0);
    await owner.query('select pg_terminate_backend(pid) from unnest($1::int[]) as pid', [
      rows.map(({ pid }) => pid),
    ]);
    await expect.poll(async () => (await browser.send('/api/health')).status).toBe(200);
  } finally {
    await owner.end();
    await app.close();
  }
});
