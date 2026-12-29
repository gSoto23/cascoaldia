import {
  DeleteObjectCommand,
  GetObjectCommand,
  paginateListObjectsV2,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { buffer } from 'node:stream/consumers';
import { z } from 'zod';
import { openFiles } from '../files/files.service.js';

// Command line entry: `node dist/operations/copy.js < dump`. Takes the database, already encrypted,
// and the private files to a bucket of another AWS account.
const env = z
  .object({
    FILES_BUCKET: z.string().min(1),
    FILES_REGION: z.string().default('us-east-1'),
    FILES_ENDPOINT: z.string().default(''),
    FILES_KEY: z.string().default(''),
    FILES_SECRET: z.string().default(''),
    COPY_BUCKET: z.string().min(1),
    COPY_REGION: z.string().default('us-east-1'),
    COPY_ENDPOINT: z.string().default(''),
    COPY_KEY: z.string().min(1),
    COPY_SECRET: z.string().min(1),
  })
  .parse(process.env);
const from = openFiles({
  region: env.FILES_REGION,
  endpoint: env.FILES_ENDPOINT,
  key: env.FILES_KEY,
  secret: env.FILES_SECRET,
});
const to = openFiles({
  region: env.COPY_REGION,
  endpoint: env.COPY_ENDPOINT,
  key: env.COPY_KEY,
  secret: env.COPY_SECRET,
});
const Bucket = env.COPY_BUCKET;
const FILES = 'files/';

async function keys(client: S3Client, bucket: string, Prefix = ''): Promise<Set<string>> {
  const found = new Set<string>();
  for await (const page of paginateListObjectsV2({ client }, { Bucket: bucket, Prefix })) {
    for (const { Key } of page.Contents ?? []) if (Key) found.add(Key.slice(Prefix.length));
  }
  return found;
}

const dump = await buffer(process.stdin);
if (dump.length === 0) throw new Error('The database came empty');
const name = `database/${new Date().toISOString().slice(0, 16).replace(':', '-')}.dump.cms`;
await to.send(new PutObjectCommand({ Bucket, Key: name, Body: dump }));

// A file never changes once it is saved, so only new ones travel.
const [own, copied] = [await keys(from, env.FILES_BUCKET), await keys(to, Bucket, FILES)];
const missing = [...own].filter((key) => !copied.has(key));
for (const key of missing) {
  const { Body, ContentType } = await from.send(
    new GetObjectCommand({ Bucket: env.FILES_BUCKET, Key: key }),
  );
  if (!Body) throw new Error(`Empty file: ${key}`);
  const file = await Body.transformToByteArray();
  await to.send(new PutObjectCommand({ Bucket, Key: FILES + key, Body: file, ContentType }));
}
// The bucket keeps what is deleted here for 35 days more, so a mistake can be undone.
const gone = [...copied].filter((key) => !own.has(key));
for (const key of gone) await to.send(new DeleteObjectCommand({ Bucket, Key: FILES + key }));

console.log(`${name}: ${dump.length} bytes. Files: ${missing.length} new, ${gone.length} removed.`);
from.destroy();
to.destroy();
