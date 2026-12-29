import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, type Env } from '../env.js';

/** Private files. Nobody gets an address: they leave only through a route that checks access. */
@Injectable()
export class FilesService implements OnApplicationShutdown {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(@Inject(ENV) env: Env) {
    this.bucket = env.FILES_BUCKET;
    this.client = new S3Client({
      region: env.FILES_REGION,
      // The local server needs an address and keys. On AWS, the server's own role is enough.
      ...(env.FILES_ENDPOINT && { endpoint: env.FILES_ENDPOINT, forcePathStyle: true }),
      ...(env.FILES_KEY && {
        credentials: { accessKeyId: env.FILES_KEY, secretAccessKey: env.FILES_SECRET },
      }),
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
