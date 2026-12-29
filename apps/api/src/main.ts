import { createApp } from './app.js';
import { readEnv } from './env.js';

const app = await createApp(readEnv(process.env));
await app.listen(3000);
