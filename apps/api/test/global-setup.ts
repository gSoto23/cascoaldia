import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomBytes } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrate } from '../src/db/migrate.js';
import type { Env } from '../src/env.js';

type FilesEnv = Pick<
  Env,
  'FILES_BUCKET' | 'FILES_REGION' | 'FILES_ENDPOINT' | 'FILES_KEY' | 'FILES_SECRET'
>;

declare module 'vitest' {
  interface ProvidedContext {
    ownerUrl: string;
    appUrl: string;
    authUrl: string;
    adminUrl: string;
    files: FilesEnv;
    smtpUrl: string;
    mailUrl: string;
  }
}

/** Every run gets its own database and bucket, made from zero and dropped at the end. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  loadEnvFile('.env');
  const { DB_PORT, DB_OWNER_PASSWORD, DB_APP_PASSWORD, DB_AUTH_PASSWORD, DB_ADMIN_PASSWORD } =
    process.env;
  const name = `radarepp_test_${randomBytes(6).toString('hex')}`;
  const url = (user: string, password = '', database = name): string =>
    `postgres://${user}:${password}@127.0.0.1:${DB_PORT ?? ''}/${database}`;

  const admin = new pg.Client({
    connectionString: url('radarepp_owner', DB_OWNER_PASSWORD, 'radarepp'),
  });
  await admin.connect();
  await admin.query(`create database ${name}`);

  const ownerUrl = url('radarepp_owner', DB_OWNER_PASSWORD);
  const appUrl = url('radarepp_app', DB_APP_PASSWORD);
  const authUrl = url('radarepp_auth', DB_AUTH_PASSWORD);
  const adminUrl = url('radarepp_admin', DB_ADMIN_PASSWORD);
  await migrate(ownerUrl, [appUrl, authUrl, adminUrl]);
  project.provide('ownerUrl', ownerUrl);
  project.provide('appUrl', appUrl);
  project.provide('authUrl', authUrl);
  project.provide('adminUrl', adminUrl);

  const files: FilesEnv = {
    FILES_BUCKET: name.replaceAll('_', '-'),
    FILES_REGION: 'us-east-1',
    FILES_ENDPOINT: `http://127.0.0.1:${process.env.FILES_PORT ?? ''}`,
    FILES_KEY: process.env.FILES_KEY ?? '',
    FILES_SECRET: process.env.FILES_SECRET ?? '',
  };
  const Bucket = files.FILES_BUCKET;
  const s3 = new S3Client({
    region: files.FILES_REGION,
    endpoint: files.FILES_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: files.FILES_KEY, secretAccessKey: files.FILES_SECRET },
  });
  await s3.send(new CreateBucketCommand({ Bucket }));
  project.provide('files', files);
  project.provide('smtpUrl', `smtp://127.0.0.1:${process.env.SMTP_PORT ?? ''}`);
  project.provide('mailUrl', `http://127.0.0.1:${process.env.MAIL_PORT ?? ''}`);

  return async () => {
    const { Contents = [] } = await s3.send(new ListObjectsV2Command({ Bucket }));
    for (const { Key } of Contents) await s3.send(new DeleteObjectCommand({ Bucket, Key }));
    await s3.send(new DeleteBucketCommand({ Bucket }));
    s3.destroy();
    await admin.query(`drop database ${name} with (force)`);
    await admin.end();
  };
}
