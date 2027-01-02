import {
  type Connection,
  connectionSchema,
  type DeviceReport,
  faceAnswerSchema,
  type GateList,
  gateListSchema,
  LINK_HEADER,
  MAX_ENTRIES,
  pendingReviewSchema,
  type TrainingPicture,
} from '@radarepp/schema';
import {
  entries,
  forget,
  keep,
  photoIds,
  recall,
  removeEntries,
  removePhoto,
  savePhoto,
} from './store.js';
import { base } from '../base.js';

/** The manager disconnected this phone, or the code no longer works. */
export class Refused extends Error {}

/** With a weak signal, waiting forever is worse than trying again. */
const TIMEOUT = 20_000;
/** A list newer than this is not asked for again. */
const FRESH = 2 * 60_000;

async function ask(
  path: string,
  token: string,
  body?: unknown,
  timeout = TIMEOUT,
): Promise<Response> {
  const picture = body instanceof Blob;
  const response = await fetch(`${base}/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { [LINK_HEADER]: token, 'content-type': picture ? 'image/jpeg' : 'application/json' },
    ...(body ? { body: picture ? body : JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(timeout),
  });
  if (response.status === 401) throw new Refused();
  if (!response.ok) throw new Error(`Unexpected answer from the server: ${response.status}`);
  return response;
}

/** Changes the code of the QR for a token of this phone, and starts clean. */
export async function connect(code: string): Promise<Connection> {
  const previous = await recall('connection');
  // What is still waiting belongs to the previous connection, and is erased below. Only a phone that
  // was disconnected loses it: any other failure stops here, to try again.
  if (previous) {
    await sendEntries(previous.token, () => undefined).catch((error: unknown) => {
      if (!(error instanceof Refused)) throw error;
    });
  }
  const connection = connectionSchema.parse(await (await ask('/gate-connect', code, {})).json());
  await forget();
  await keep('connection', connection);
  return connection;
}

/** The server compares it with the photo of the badge. */
export async function confirmFace(token: string, personId: string, picture: Blob) {
  const response = await ask(`/gate-access/people/${personId}/face`, token, picture, 8000);
  return faceAnswerSchema.parse(await response.json()).same;
}

/** If a station stopped this person before. Without signal, nobody knows. */
export async function pendingReview(token: string, personId: string) {
  const response = await ask(`/gate-access/people/${personId}/review`, token, undefined, 5000);
  return pendingReviewSchema.parse(await response.json()).review;
}

export async function finishReview(token: string, id: string, wore: boolean): Promise<void> {
  await ask(`/gate-access/reviews/${id}`, token, { wore });
}

/** Only of who accepted it: the server checks it again. */
export async function keepPicture(
  token: string,
  personId: string,
  { id, why, saw }: TrainingPicture,
  picture: Blob,
): Promise<void> {
  const about = new URLSearchParams({ id, why, saw: saw.join() });
  await ask(`/gate-access/people/${personId}/training?${about.toString()}`, token, picture);
}

/**
 * `held` says what is on the screen, and may still change. Asked at the last moment: someone may have
 * scanned while this waited its turn, and what the server gets first is what stays.
 */
async function sendEntries(token: string, held: () => string | undefined): Promise<boolean> {
  const kept = await entries();
  const waiting = kept.filter((entry) => entry.id !== held());
  for (let i = 0; i < waiting.length; i += MAX_ENTRIES) {
    const batch = waiting.slice(i, i + MAX_ENTRIES);
    await ask('/gate-access/entries', token, { entries: batch });
    // Only now: if the answer gets lost, they go again and the server knows them.
    await removeEntries(batch.map(({ id }) => id));
  }
  return waiting.length > 0;
}

async function bringPhotos(token: string, list: GateList): Promise<void> {
  const wanted = new Set(list.people.flatMap(({ photoId }) => photoId ?? []));
  const own = await photoIds();
  for (const id of [...own].filter((one) => !wanted.has(one))) await removePhoto(id);
  const missing = [...wanted].filter((one) => !own.has(one));
  // A few at a time, so a weak signal still has room for the entries.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let id = missing.pop(); id; id = missing.pop()) {
        const response = await ask(`/gate-access/photos/${id}`, token).catch((error: unknown) => {
          if (error instanceof Refused) throw error;
          return undefined;
        });
        if (response) await savePhoto(id, await response.blob());
      }
    }),
  );
}

/** How this phone or station is doing, after trying to send what waits. */
export async function report(state: Omit<DeviceReport, 'version' | 'waiting'>): Promise<void> {
  const connection = await recall('connection');
  if (!connection) return;
  const waiting = (await entries()).length;
  await ask('/gate-access/status', connection.token, { ...state, version: VERSION, waiting });
}

let running: Promise<unknown> = Promise.resolve();

/**
 * Sends what waits, and brings the list when it is not fresh. One at a time.
 * Says if the server answered: with nothing to ask, nobody knows if there is signal.
 */
export function sync(held: () => string | undefined, now = false): Promise<boolean> {
  const work = async () => {
    const connection = await recall('connection');
    if (!connection) return false;
    try {
      const sent = await sendEntries(connection.token, held);
      const before = await recall('list');
      const age = before ? Date.now() + before.behind - Date.parse(before.madeAt) : Infinity;
      if (!now && age < FRESH) return sent;
      const asked = Date.now();
      const response = await ask('/gate-access/list', connection.token);
      const list = gateListSchema.parse(await response.json());
      await keep('list', { ...list, behind: Date.parse(list.madeAt) - asked });
      await bringPhotos(connection.token, list);
      return true;
    } catch (error) {
      if (error instanceof Refused) await forget();
      throw error;
    }
  };
  const next = running.then(work, work);
  running = next;
  return next;
}
