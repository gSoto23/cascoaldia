import type { Connection, EntryInput, GateList } from '@radarepp/schema';
import type { Pin } from './pin.js';
import { base } from '../base.js';

/** What the phone keeps to work without signal. */
interface Kept {
  connection: Connection;
  pin: Pin;
  /** How far the clock of the phone is behind the server, in milliseconds. */
  list: GateList & { behind: number };
}

let opened: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(`gate${base}`, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('kept');
      request.result.createObjectStore('photos');
      request.result.createObjectStore('entries', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('The phone could not open its storage'));
    };
  });
  return opened;
}

type Table = 'kept' | 'photos' | 'entries';

/** Runs in one transaction, and ends when the phone really saved it. */
async function use<T>(
  tables: Table[],
  mode: IDBTransactionMode,
  work: (table: (name: Table) => IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(tables, mode);
    const request = work((name) => transaction.objectStore(name));
    transaction.oncomplete = () => {
      resolve(request.result);
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('The phone could not save'));
    };
  });
}

export const recall = <K extends keyof Kept>(key: K): Promise<Kept[K] | undefined> =>
  use(['kept'], 'readonly', (table) => table('kept').get(key) as IDBRequest<Kept[K] | undefined>);

export const keep = <K extends keyof Kept>(key: K, value: Kept[K]) =>
  use(['kept'], 'readwrite', (table) => table('kept').put(value, key));

export const photo = (id: string): Promise<Blob | undefined> =>
  use(['photos'], 'readonly', (table) => table('photos').get(id) as IDBRequest<Blob | undefined>);

export const photoIds = async (): Promise<Set<string>> =>
  new Set((await use(['photos'], 'readonly', (table) => table('photos').getAllKeys())) as string[]);

export const savePhoto = (id: string, blob: Blob) =>
  use(['photos'], 'readwrite', (table) => table('photos').put(blob, id));

export const removePhoto = (id: string) =>
  use(['photos'], 'readwrite', (table) => table('photos').delete(id));

/** The queue: what was scanned and the server does not have yet. */
export const entries = (): Promise<EntryInput[]> =>
  use(['entries'], 'readonly', (table) => table('entries').getAll() as IDBRequest<EntryInput[]>);

export const saveEntry = (entry: EntryInput) =>
  use(['entries'], 'readwrite', (table) => table('entries').put(entry));

export async function removeEntries(ids: string[]): Promise<void> {
  for (const id of ids) {
    await use(['entries'], 'readwrite', (table) => table('entries').delete(id));
  }
}

/** Leaves nothing about the plant in the phone. */
export const forget = () =>
  use(['kept', 'photos', 'entries'], 'readwrite', (table) => {
    table('photos').clear();
    table('entries').clear();
    return table('kept').clear();
  });
