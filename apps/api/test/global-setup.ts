import { randomBytes } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrate } from '../src/db/migrate.js';

declare module 'vitest' {
  interface ProvidedContext {
    ownerUrl: string;
    appUrl: string;
    authUrl: string;
  }
}

/** Every run gets its own database, migrated from zero and dropped at the end. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  loadEnvFile('.env');
  const { DB_PORT, DB_OWNER_PASSWORD, DB_APP_PASSWORD, DB_AUTH_PASSWORD } = process.env;
  const name = `casco_test_${randomBytes(6).toString('hex')}`;
  const url = (user: string, password = '', database = name): string =>
    `postgres://${user}:${password}@127.0.0.1:${DB_PORT ?? ''}/${database}`;

  const admin = new pg.Client({ connectionString: url('casco_owner', DB_OWNER_PASSWORD, 'casco') });
  await admin.connect();
  await admin.query(`create database ${name}`);

  const ownerUrl = url('casco_owner', DB_OWNER_PASSWORD);
  const appUrl = url('casco_app', DB_APP_PASSWORD);
  const authUrl = url('casco_auth', DB_AUTH_PASSWORD);
  await migrate(ownerUrl, [appUrl, authUrl]);
  project.provide('ownerUrl', ownerUrl);
  project.provide('appUrl', appUrl);
  project.provide('authUrl', authUrl);

  return async () => {
    await admin.query(`drop database ${name} with (force)`);
    await admin.end();
  };
}
