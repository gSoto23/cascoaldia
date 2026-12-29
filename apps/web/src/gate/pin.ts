import { hex } from './fingerprint.js';
import { keep, recall } from './store.js';

/** A lock for the screen. Only the phone knows it. */
export interface Pin {
  salt: Uint8Array<ArrayBuffer>;
  hash: string;
  wrong: number;
  /** Until when it does not accept another try. */
  waitUntil: number;
}

const MAX_WRONG = 5;
const WAIT = 60_000;

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 300_000 },
    key,
    256,
  );
  return hex(bits);
}

export async function savePin(pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await keep('pin', { salt, hash: await derive(pin, salt), wrong: 0, waitUntil: 0 });
}

/** Undefined when it opens, or what to tell the guard. */
export async function tryPin(pin: string): Promise<string | undefined> {
  const saved = await recall('pin');
  if (!saved) return 'Este celular ya no está conectado.';
  if (Date.now() < saved.waitUntil) return 'Fueron muchos intentos. Esperá un minuto.';
  if ((await derive(pin, saved.salt)) === saved.hash) {
    await keep('pin', { ...saved, wrong: 0, waitUntil: 0 });
    return undefined;
  }
  const wrong = saved.wrong + 1;
  const blocked = wrong >= MAX_WRONG;
  await keep('pin', {
    ...saved,
    wrong: blocked ? 0 : wrong,
    waitUntil: blocked ? Date.now() + WAIT : 0,
  });
  return blocked ? 'Fueron muchos intentos. Esperá un minuto.' : 'Ese no es el PIN.';
}
