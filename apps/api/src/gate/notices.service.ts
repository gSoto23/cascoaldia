import { Inject, Injectable, Logger } from '@nestjs/common';
import { PAPERS } from '@radarepp/rules';

import { AccessService } from '../access/access.service.js';
import { ContractorsService } from '../contractors/contractors.service.js';
import { Database } from '../db/database.js';
import { ENV, type Env } from '../env.js';
import { type Mail, MailService } from '../mail.service.js';
import { PeopleService } from '../people/people.service.js';
import { today } from '../today.js';
import { gateNotices, type gateEntries } from './schema.js';

type Entry = typeof gateEntries.$inferSelect;

const papers: readonly string[] = PAPERS;

/** Tells the managers who did not pass: once a day for each person, or for each contractor. */
@Injectable()
export class NoticesService {
  private readonly logger = new Logger(NoticesService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(Database) private readonly database: Database,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(ContractorsService) private readonly contractors: ContractorsService,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  /** The phone does not wait for the mail, and a failure there never loses an entry. */
  stopped(companyId: string, entries: Entry[]): void {
    if (entries.length === 0) return;
    this.send(companyId, entries).catch((error: unknown) => {
      this.logger.error('The notice of the gate was not sent', error);
    });
  }

  private async send(companyId: string, entries: Entry[]): Promise<void> {
    const { permits } = await this.contractors.permits(companyId);
    const lines = await this.database.withCompany(companyId, async (tx) => {
      const names = await this.people.names(
        tx,
        entries.flatMap(({ personId }) => personId ?? []),
      );
      const subjects = new Map<string, string>();
      for (const { personId, reasons } of entries) {
        // An unknown badge has nobody to talk about. It stays in the list of entries.
        if (!personId) continue;
        const company =
          reasons.some(({ code }) => papers.includes(code)) &&
          permits.find((permit) => permit.personId === personId)?.contractor;
        if (company) subjects.set(company.id, `${company.name}: su empresa no está al día.`);
        else subjects.set(personId, names.get(personId) ?? '');
      }
      if (subjects.size === 0) return [];
      const added = await tx
        .insert(gateNotices)
        .values([...subjects.keys()].map((subjectId) => ({ day: today(), subjectId })))
        .onConflictDoNothing()
        .returning({ subjectId: gateNotices.subjectId });
      return added.map(({ subjectId }) => subjects.get(subjectId) ?? '');
    });
    if (lines.length === 0) return;
    for (const to of await this.access.managerEmails(companyId)) {
      await this.mail.send(stoppedMail(to, lines, this.env.APP_URL));
    }
  }
}

/** The reasons stay inside: a mail can be read by others. */
const stoppedMail = (to: string, lines: string[], url: string): Mail => ({
  to,
  subject: 'Alguien no pasó en la portería',
  text: `Hoy no pasó en la portería:

${lines.map((line) => `- ${line}`).join('\n')}

Mirá el motivo en ${url}/ingresos

Este aviso llega una vez al día por cada persona o empresa.

RadarEPP
`,
});
