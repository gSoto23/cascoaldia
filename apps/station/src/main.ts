import { createServer, type IncomingMessage, request, type ServerResponse } from 'node:http';
import { request as secureRequest } from 'node:https';
import { readFile } from 'node:fs/promises';
import { compareWithAmazon } from './amazon.ts';
import { EquipmentModel } from './equipment.ts';
import { FaceModel, SAME } from './face.ts';
import { open } from './image.ts';

/** Only this computer can talk to it. */
const PORT = 8090;
const HOST = `localhost:${PORT}`;
const MAX_BYTES = 12_000_000;
const site = new URL(process.env.SITE ?? 'http://localhost:8080');

const equipment = await EquipmentModel.load();
const faces = await FaceModel.load();

async function read(incoming: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of incoming as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > MAX_BYTES) throw new Error('The pictures are too big');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

async function look(file: Buffer, photo?: Buffer) {
  const picture = await open(file);
  const alike = photo && (await faces.compare(await open(photo), picture));
  return {
    equipment: await equipment.look(picture),
    face: photo ? alike !== undefined && alike >= SAME : null,
  };
}

/** The same two pictures, inside or with Amazon. */
async function compare(picture: Buffer, photo: Buffer, way: string | null) {
  const start = performance.now();
  const alike =
    way === 'amazon'
      ? await compareWithAmazon(photo, picture)
      : await faces.compare(await open(photo), await open(picture));
  return { alike: alike ?? null, limit: SAME, milliseconds: performance.now() - start };
}

/** Everything else is the site, so the page of the station and this program share an address. */
function pass(incoming: IncomingMessage, outgoing: ServerResponse) {
  const ask = site.protocol === 'https:' ? secureRequest : request;
  const forward = ask(
    new URL(incoming.url ?? '/', site),
    { method: incoming.method, headers: { ...incoming.headers, host: site.host } },
    (answer) => {
      outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(outgoing);
    },
  );
  forward.on('error', () => {
    if (outgoing.headersSent) outgoing.destroy();
    else outgoing.writeHead(502).end();
  });
  incoming.pipe(forward);
}

/** One picture at a time: two at once only make both slower. */
let turn: Promise<unknown> = Promise.resolve();

async function answer(incoming: IncomingMessage, outgoing: ServerResponse) {
  const { pathname, searchParams } = new URL(incoming.url ?? '/', `http://${HOST}`);
  if (!pathname.startsWith('/station/')) {
    pass(incoming, outgoing);
    return;
  }
  // Another page open in this computer cannot use the camera models, nor spend on Amazon.
  const { host, 'sec-fetch-site': from = 'same-origin' } = incoming.headers;
  if (host !== HOST || (from !== 'same-origin' && incoming.method !== 'GET')) {
    outgoing.writeHead(403).end();
    return;
  }
  if (pathname === '/station/test' && incoming.method === 'GET') {
    const page = await readFile(new URL('./test.html', import.meta.url));
    outgoing.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
    return;
  }
  if (incoming.method !== 'POST') {
    outgoing.writeHead(404).end();
    return;
  }
  // The photo of the badge goes first, and the address says how long it is.
  const body = await read(incoming);
  const end = Number(searchParams.get('photo') ?? 0);
  const [photo, picture] = [body.subarray(0, end), body.subarray(end)];
  const mine = turn.then((): Promise<unknown> =>
    pathname === '/station/compare'
      ? compare(picture, photo, searchParams.get('way'))
      : look(picture, end > 0 ? photo : undefined),
  );
  turn = mine.catch(() => undefined);
  const result = JSON.stringify(await mine);
  outgoing
    .writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    .end(result);
}

createServer((incoming, outgoing) => {
  answer(incoming, outgoing).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Unknown problem');
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  });
}).listen(PORT, 'localhost', () => {
  console.log(`Prueba de equipo y cara: http://${HOST}/station/test`);
  console.log(`Estación: http://${HOST}/<cuenta>/estacion`);
});
