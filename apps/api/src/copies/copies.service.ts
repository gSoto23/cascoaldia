import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import type { AccountCopies, Conflict } from '@radarepp/schema';
import { desc } from 'drizzle-orm';
import { once } from 'node:events';
import type { Readable } from 'node:stream';
import { setImmediate as breathe } from 'node:timers/promises';
import yazl from 'yazl';
import type { Manager } from '../access/access.service.js';
import { accidentTopics } from '../accidents/copy.js';
import { AdministrationService } from '../administration/administration.service.js';
import { contractorTopics, documentFiles } from '../contractors/copy.js';
import { Database, type Transaction } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { equipmentTopics, signatureFiles } from '../equipment/copy.js';
import { FilesService } from '../files/files.service.js';
import { gateTopics, trainingFiles } from '../gate/copy.js';
import { courseFiles, courseTopics } from '../induction/copy.js';
import { orderTopics } from '../orders/copy.js';
import { peopleTopic, photoFiles } from '../people/copy.js';
import { PeopleService } from '../people/people.service.js';
import { requestsTopic } from '../privacy/copy-topic.js';
import { profileTopics } from '../profile/copy.js';
import { brandTopic } from '../brand/copy.js';
import { drawExcel } from '../reports/excel.js';
import { type Cell, fileName, written } from '../reports/report.js';
import { ReportsService } from '../reports/reports.service.js';
import { today } from '../today.js';
import { accountCopies } from './schema.js';
import { type CopyFile, day, type Topic } from './topic.js';

/** Rows of one spreadsheet. A longer topic goes on in another file. */
const ROWS = 5000;
/** Shown to the managers. The rest is in the copy itself. */
const LAST = 10;

const copiesTopic: Topic = {
  name: 'Copias de la cuenta',
  tables: ['account_copies'],
  columns: [
    ['Fecha', 0.12],
    ['La descargó', 0.3],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select()
        .from(accountCopies)
        .orderBy(accountCopies.createdAt, accountCopies.id)
        .limit(limit)
        .offset(offset)
    ).map((one) => [day(one.createdAt), one.takenBy]),
};

export const topics: Topic[] = [
  peopleTopic,
  ...equipmentTopics,
  ...orderTopics,
  ...courseTopics,
  ...contractorTopics,
  ...gateTopics,
  ...profileTopics,
  ...accidentTopics,
  brandTopic,
  requestsTopic,
  copiesTopic,
];

/** Tables that are not in any topic, and why. */
export const leftOut: Record<string, string> = {
  companies: 'Its name is in every file',
  managers: 'It has its own file, because their names are in the schema of the access',
  contractor_links: 'Only a key',
  induction_links: 'Only a key',
  worker_pins: 'Only a key',
  worker_phones: 'Only a key',
  gate_notices: 'Which mails were already sent that day',
};

const lists = [photoFiles, signatureFiles, documentFiles, courseFiles, trainingFiles];

interface Heading {
  company: string;
  made: string;
}

/** Everything an account keeps, in one file, for when it leaves or wants its own copy. */
@Injectable()
export class CopiesService {
  private readonly logger = new Logger(CopiesService.name);
  /** One at a time for each account. In memory, because there is one server. */
  private readonly busy = new Set<string>();

  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(AdministrationService) private readonly administration: AdministrationService,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(ReportsService) private readonly reports: ReportsService,
  ) {}

  list(companyId: string): Promise<AccountCopies> {
    return this.database.withCompany(companyId, async (tx) => {
      const found = await tx
        .select()
        .from(accountCopies)
        .orderBy(desc(accountCopies.createdAt))
        .limit(LAST);
      return {
        copies: found.map(({ id, takenBy, createdAt }) => ({
          id,
          takenBy,
          takenAt: createdAt.toISOString(),
        })),
      };
    });
  }

  /** What is written goes first, and then each file as it is read: none waits in memory. */
  async take(manager: Manager): Promise<{ name: string; body: Readable }> {
    const { companyId } = manager;
    if (this.busy.has(companyId)) {
      throw new ConflictException({ code: 'COPY_BUSY' } satisfies Conflict);
    }
    this.busy.add(companyId);
    try {
      // Before anything leaves: whoever took it stays written, also if they do not finish.
      await this.database.withCompany(companyId, (tx) =>
        tx.insert(accountCopies).values({ takenBy: manager.name }),
      );
      const { managers } = await this.administration.ofCompany(companyId);
      const { company, sheets, files } = await this.database.withCompany(
        companyId,
        (tx) => this.read(tx, manager),
        'still',
      );
      const zip = new yazl.ZipFile();
      const body = zip.outputStream as Readable;
      // A file that breaks halfway is told here, and without it the server would stop.
      zip.on('error', (error: Error) => body.destroy(error));
      sheets.push([
        'Administradores',
        sheet(company, 'Administradores', managerColumns, managers.map(shown)),
      ]);
      zip.addBuffer(Buffer.from(about(company)), 'LEEME.txt');
      for (const [name, file] of sheets) {
        zip.addBuffer(file, `datos/${name}.xlsx`, { compress: false });
      }
      body.once('close', () => {
        this.busy.delete(companyId);
      });
      // On its own: the answer already began.
      void this.fill(zip, body, files);
      return {
        name: `${fileName({ title: 'copia', about: `${company.company} ${today()}` })}.zip`,
        body,
      };
    } catch (error) {
      this.busy.delete(companyId);
      throw error;
    }
  }

  private async read(tx: Transaction, manager: Manager) {
    const heading = await this.reports.heading(tx, manager);
    const names = await this.people.allNames(tx);
    const sheets: [string, Buffer][] = [];
    for (const topic of topics) {
      for (let part = 0; ; part++) {
        const rows = await topic.rows(tx, { limit: ROWS, offset: part * ROWS }, names);
        if (rows.length === 0 && part > 0) break;
        const name = part === 0 ? topic.name : `${topic.name} ${part + 1}`;
        sheets.push([name, sheet(heading, topic.name, topic.columns, rows)]);
        if (rows.length < ROWS) break;
        // Drawing one takes a moment, and the gate also needs the server.
        await breathe();
      }
    }
    const files: CopyFile[] = [];
    for (const list of lists) files.push(...(await list(tx, manager.companyId, names)));
    return { company: heading, sheets, files };
  }

  private async fill(zip: yazl.ZipFile, body: Readable, files: CopyFile[]): Promise<void> {
    const lost: string[] = [];
    try {
      for (const file of files) {
        if (body.destroyed) return;
        if ('text' in file) {
          zip.addBuffer(Buffer.from(file.text), file.path);
          continue;
        }
        let source: Readable;
        try {
          source = (await this.files.readStream(file.key)).body;
        } catch (error) {
          // One lost file must not take the rest with it, and it must be said.
          this.logger.error(`A file of a copy could not be read`, describeError(error));
          lost.push(file.path);
          continue;
        }
        const left = () => source.destroy();
        body.once('close', left);
        zip.addReadStream(source, file.path, { compress: false });
        await once(source, 'close');
        body.off('close', left);
      }
      if (lost.length > 0) {
        zip.addBuffer(
          Buffer.from(`Estos archivos no se pudieron leer:\n\n${lost.join('\n')}\n`),
          'NO SE PUDIERON LEER.txt',
        );
      }
      zip.end();
    } catch (error) {
      // The browser has to see a download that failed, and not a short file.
      this.logger.error('A copy did not finish', describeError(error));
      body.destroy(new Error('The copy did not finish'));
    }
  }
}

const managerColumns: Topic['columns'] = [
  ['Nombre', 0.3],
  ['Correo', 0.4],
  ['Qué puede hacer', 0.2],
];
const shown = ({ name, email, role }: { name: string; email: string; role: string }): Cell[] => [
  name,
  email,
  role === 'safety' ? 'Todo' : 'Solo bodega',
];

const sheet = (
  heading: Heading,
  title: string,
  columns: Topic['columns'],
  rows: Cell[][],
): Buffer =>
  drawExcel({
    ...heading,
    title,
    about: '',
    facts: [['Filas', String(rows.length)]],
    sections: [{ title, columns: columns.map(([name, width]) => ({ title: name, width })), rows }],
  });

const about = ({ company, made }: Heading) => `Copia de los datos de ${company} en RadarEPP
${made}. Datos al ${written(today())}.

Qué trae
- datos: una hoja de Excel por tema. Si un tema es muy largo, sigue en otro archivo con el mismo nombre y un número.
- fotos, firmas y documentos: cada archivo con el nombre de la persona o del contratista. La hoja de cada tema dice cuál es de cada fila.
- cursos: cada versión publicada, con sus lecciones, preguntas y respuestas, y sus videos y audios.

Qué no trae
- PIN, contraseñas y enlaces. Son llaves para entrar y no se guardan de forma que se puedan leer.

Cuidala: tiene datos personales. Guardala solo donde los vea quien debe verlos.
`;
