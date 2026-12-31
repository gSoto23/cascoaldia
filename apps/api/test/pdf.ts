import { inflateSync } from 'node:zlib';
import { expect } from 'vitest';

/** What someone can read in a PDF, and how many drawings it has. */
export async function readPdf(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('application/pdf');
  const file = Buffer.from(await response.arrayBuffer()).toString('latin1');
  expect(file.slice(0, 5)).toBe('%PDF-');
  const streams = [...file.matchAll(/stream\n([\s\S]*?)\nendstream/g)].flatMap(([, body = '']) => {
    try {
      return inflateSync(Buffer.from(body, 'latin1')).toString('latin1');
    } catch {
      return [];
    }
  });
  const text = streams
    .flatMap((stream) =>
      [...stream.matchAll(/\[(.*?)\] TJ/g)].map(([, parts = '']) =>
        [...parts.matchAll(/<([0-9a-f]*)>/g)]
          .map(([, hex = '']) => Buffer.from(hex, 'hex').toString('latin1'))
          .join(''),
      ),
    )
    .join(' ');
  return {
    text: text.replace(/\s+/g, ' '),
    images: file.split('/Subtype /Image').length - 1,
    name: /filename="(.*)"/.exec(response.headers.get('content-disposition') ?? '')?.[1],
  };
}
