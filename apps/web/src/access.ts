import {
  type AccessDenied,
  accessDeniedSchema,
  type Me,
  meSchema,
  providersSchema,
} from '@casco/schema';
import { twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const auth = createAuthClient({ plugins: [twoFactorClient()] });

/** The server decides which screen comes next; the app only draws it. */
export async function loadMe(): Promise<Me | AccessDenied['code']> {
  const response = await fetch('/api/me');
  if (response.ok) return meSchema.parse(await response.json());
  if (response.status === 401 || response.status === 403) {
    return accessDeniedSchema.parse(await response.json()).code;
  }
  throw new Error(`Unexpected answer from the server: ${response.status}`);
}

export async function loadProviders() {
  return providersSchema.parse(await (await fetch('/api/providers')).json());
}

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'El correo o la contraseña no coinciden.',
  INVALID_PASSWORD: 'La contraseña no coincide.',
  PASSWORD_TOO_SHORT: 'Le faltan letras: son 12 como mínimo.',
  PASSWORD_TOO_LONG: 'Es muy larga: son 128 letras como máximo.',
  INVALID_CODE: 'Ese código no sirve. Esperá el siguiente e intentá de nuevo.',
  INVALID_BACKUP_CODE: 'Ese código de respaldo no sirve o ya se usó.',
  INVALID_TWO_FACTOR_COOKIE: 'Pasó mucho tiempo. Volvé a entrar con tu contraseña.',
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'Fueron muchos intentos. Volvé a entrar con tu contraseña.',
  ACCOUNT_TEMPORARILY_LOCKED: 'Fueron muchos intentos. Esperá 15 minutos.',
  // These arrive in the address when an outside account comes back.
  signup_disabled: 'Esa cuenta no está registrada. Pedile acceso a quien administra Casco al Día.',
  account_not_linked: 'No se pudo confirmar el correo de esa cuenta. Entrá con tu contraseña.',
};

export function explain(error: { code?: string | undefined; status?: number }): string {
  if (error.status === 429 && !error.code) return 'Fueron muchos intentos. Esperá unos minutos.';
  return messages[error.code ?? ''] ?? 'Algo falló. Intentá de nuevo.';
}
