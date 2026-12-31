// Creates .env with random local secrets, and adds the keys that later versions need.
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../.env', import.meta.url));
const secret = () => randomBytes(24).toString('hex');

const defaults = {
  WEB_PORT: '8080',
  DB_PORT: '54329',
  DB_OWNER_PASSWORD: secret(),
  DB_APP_PASSWORD: secret(),
  DB_AUTH_PASSWORD: secret(),
  DB_ADMIN_PASSWORD: secret(),
  AUTH_SECRET: secret(),
  FILES_PORT: '54330',
  FILES_KEY: secret(),
  FILES_SECRET: secret(),
  // Mail of the local system: http://localhost:54331
  MAIL_PORT: '54331',
  SMTP_PORT: '54332',
  // Password of the invented managers.
  SEED_PASSWORD: secret(),
  // Empty, the stations do not compare faces: docs/estacion.md.
  FACES_KEY: '',
  FACES_SECRET: '',
  // Empty, the editor does not turn text into voice: docs/capacitaciones.md.
  SPEECH_KEY: '',
  SPEECH_VOICE: '',
  // Empty hides the button. How to fill them: docs/acceso.md.
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  MICROSOFT_CLIENT_ID: '',
  MICROSOFT_CLIENT_SECRET: '',
};

if (!existsSync(file)) writeFileSync(file, '', { mode: 0o600 });
const present = new Set([...readFileSync(file, 'utf8').matchAll(/^(\w+)=/gm)].map((m) => m[1]));
const missing = Object.entries(defaults).filter(([key]) => !present.has(key));
appendFileSync(file, missing.map(([key, value]) => `${key}=${value}\n`).join(''));
