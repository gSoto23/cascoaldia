import { z } from 'zod';
import { MailService } from '../mail.service.js';

// Command line entry: `node dist/operations/alert.js <what happened>`. It never says who it was about.
const env = z
  .object({ SMTP_URL: z.url(), MAIL_FROM: z.string().min(1), ALERT_EMAIL: z.email() })
  .parse(process.env);
const mail = new MailService(env);
const text = process.argv.slice(2).join(' ');
await mail.send({ to: env.ALERT_EMAIL, subject: `Alerta de RadarEPP: ${text}`, text });
mail.onApplicationShutdown();
