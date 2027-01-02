import { createServer, type IncomingMessage, request, type ServerResponse } from 'node:http';
import { request as secureRequest } from 'node:https';
import { readFile } from 'node:fs/promises';
import { EquipmentModel } from './equipment.ts';
import { open } from './image.ts';
import { MODEL } from './models.ts';

/** Only this computer can talk to it. */
const PORT = 8090;
const HOST = `localhost:${PORT}`;
const MAX_BYTES = 12_000_000;
const site = new URL(process.env.SITE ?? 'http://localhost:8080');

const equipment = await EquipmentModel.load();

async function read(incoming: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of incoming as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > MAX_BYTES) throw new Error('The picture is too big');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/** Everything else is the site, so the page of the station and this program share an address. */
function pass(incoming: IncomingMessage, outgoing: ServerResponse) {
  const ask = site.protocol === 'https:' ? secureRequest : request;
  // Only the path: with a whole address, the answer could come from somewhere else.
  const { pathname, search } = new URL(incoming.url ?? '/', `http://${HOST}`);
  const forward = ask(
    new URL(pathname.replace(/^\/+/, '/') + search, site),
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
  const { pathname } = new URL(incoming.url ?? '/', `http://${HOST}`);
  if (!pathname.startsWith('/station/')) {
    pass(incoming, outgoing);
    return;
  }
  // Another page open in this computer cannot use the camera models.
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
  if (pathname === '/station/state' && incoming.method === 'GET') {
    outgoing
      .writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      .end(JSON.stringify({ model: MODEL }));
    return;
  }
  if (pathname !== '/station/look' || incoming.method !== 'POST') {
    outgoing.writeHead(404).end();
    return;
  }
  const file = await read(incoming);
  const mine = turn.then(async () => equipment.look(await open(file)));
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
  console.log(`Prueba de equipo: http://${HOST}/station/test`);
  console.log(`Estación: http://${HOST}/<cuenta>/estacion`);
});
