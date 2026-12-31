import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, type Env } from '../env.js';

/** The local server needs an address and keys. On AWS, the server's own role is enough. */
export const openFiles = (at: {
  region: string;
  endpoint: string;
  key: string;
  secret: string;
  /** How long to wait for an answer, in milliseconds. Without it, forever. */
  patience?: number;
}) =>
  new S3Client({
    region: at.region,
    ...(at.patience && {
      requestHandler: {
        connectionTimeout: at.patience,
        requestTimeout: at.patience,
        throwOnRequestTimeout: true,
      },
    }),
    ...(at.endpoint && { endpoint: at.endpoint, forcePathStyle: true }),
    ...(at.key && { credentials: { accessKeyId: at.key, secretAccessKey: at.secret } }),
  });

/** A save waits inside a transaction: a store that does not answer would hold the database. */
const PATIENCE = 10_000;

/** Private files. Nobody gets an address: they leave only through a route that checks access. */
@Injectable()
export class FilesService implements OnApplicationShutdown {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(@Inject(ENV) env: Env) {
    this.bucket = env.FILES_BUCKET;
    this.client = openFiles({
      region: env.FILES_REGION,
      endpoint: env.FILES_ENDPOINT,
      key: env.FILES_KEY,
      secret: env.FILES_SECRET,
      patience: PATIENCE,
    });
  }

  async save(key: string, body: Buffer, type: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: type }),
    );
  }

  async read(key: string): Promise<Buffer> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!Body) throw new Error(`Empty file: ${key}`);
    return Buffer.from(await Body.transformToByteArray());
  }

  async remove(keys: string[]): Promise<void> {
    await this.client.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
      }),
    );
  }

  onApplicationShutdown(): void {
    this.client.destroy();
  }
}
