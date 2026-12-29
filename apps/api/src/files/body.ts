import { PayloadTooLargeException } from '@nestjs/common';
import type { Request } from 'express';

/** Reads a file once the route already knows who sends it, so strangers cannot fill the memory. */
export async function readFile(request: Request, maxMegabytes: number): Promise<Buffer> {
  const max = maxMegabytes * 1024 * 1024;
  if (Number(request.headers['content-length']) > max) throw new PayloadTooLargeException();
  const parts: Buffer[] = [];
  let size = 0;
  // Keeps the connection open, so the answer still arrives when the file is too large.
  for await (const part of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > max) throw new PayloadTooLargeException();
    parts.push(part);
  }
  return Buffer.concat(parts);
}
