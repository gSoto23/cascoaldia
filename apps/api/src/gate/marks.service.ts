import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationShutdown,
} from '@nestjs/common';
import {
  type Mark,
  MARKED,
  type QueuedPicture,
  TRAINING_DAYS,
  type TrainingQueue,
} from '@radarepp/schema';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import type { Readable } from 'node:stream';
import type pg from 'pg';
import yazl from 'yazl';
import { AdministrationService } from '../administration/administration.service.js';
import { Database } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { openPool } from '../db/pool.js';
import { ENV, type Env } from '../env.js';
import { FilesService } from '../files/files.service.js';
import { sizeOf } from '../files/images.js';
import { written } from '../reports/report.js';
import { addDays, dayOf, today } from '../today.js';
import { trainingPictures } from './schema.js';
import { trainingKey, TrainingService } from './training.service.js';

/** What the screen receives at once. */
const TURN = 50;

/** The same names as the collection these pictures are mixed with. */
const without: Record<(typeof MARKED)[number], string> = {
  helmet: 'no_helmet',
  goggles: 'no_goggle',
  vest: 'no_vest',
  gloves: 'no_gloves',
  boots: 'no_boots',
};
const kinds: string[] = [...MARKED, ...MARKED.map((item) => without[item])];

const GROUPS = ['train', 'valid', 'test'] as const;

/** All the pictures of a person go together, and always to the same group: 70, 15 and 15 of 100. */
export function groupOf(personId: string): (typeof GROUPS)[number] {
  const part = createHash('sha256').update(personId).digest().readUInt32BE() / 2 ** 32;
  return part < 0.7 ? 'train' : part < 0.85 ? 'valid' : 'test';
}

interface Marked {
  id: string;
  companyId: string;
  group: (typeof GROUPS)[number];
  marks: Mark[];
  width: number;
  height: number;
  day: string;
}

/** For who runs the platform: a person says what each picture shows, and then they are taken to train. */
@Injectable()
export class MarksService implements OnApplicationShutdown {
  private readonly logger = new Logger(MarksService.name);
  private readonly pool: pg.Pool;
  private readonly db: NodePgDatabase;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(Database) private readonly database: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(TrainingService) private readonly training: TrainingService,
    @Inject(AdministrationService) private readonly administration: AdministrationService,
  ) {
    this.pool = openPool(env.ADMIN_DATABASE_URL, 1);
    this.db = drizzle(this.pool);
  }

  /** The database counts them: this role cannot read the pictures. */
  private async counts() {
    const { rows } = await this.db.execute<{
      company_id: string;
      waiting: number;
      marked: number;
    }>(sql`select * from training_counts()`);
    return rows;
  }

  async queue(): Promise<TrainingQueue> {
    const counts = await this.counts();
    const { companies } = await this.administration.list();
    const names = new Map(companies.map(({ id, name }) => [id, name]));
    const pictures: QueuedPicture[] = [];
    for (const { company_id: companyId, waiting } of counts) {
      if (waiting === 0) continue;
      const found = await this.database.withCompany(companyId, (tx) =>
        tx
          .select()
          .from(trainingPictures)
          .where(isNull(trainingPictures.marks))
          .orderBy(trainingPictures.createdAt)
          .limit(TURN),
      );
      for (const { id, why, saw, createdAt } of found) {
        const company = names.get(companyId) ?? '';
        pictures.push({ id, companyId, company, why, saw, takenAt: createdAt.toISOString() });
      }
    }
    return {
      waiting: counts.reduce((sum, one) => sum + one.waiting, 0),
      marked: counts.reduce((sum, one) => sum + one.marked, 0),
      pictures: pictures.sort((a, b) => a.takenAt.localeCompare(b.takenAt)).slice(0, TURN),
    };
  }

  async picture(companyId: string, id: string): Promise<Buffer> {
    const found = await this.database.withCompany(companyId, (tx) =>
      tx.$count(trainingPictures, eq(trainingPictures.id, id)),
    );
    if (found === 0) throw new NotFoundException();
    return this.files.read(trainingKey(companyId, id));
  }

  /** Marking it again replaces what was there. */
  async mark(companyId: string, id: string, marks: Mark[]): Promise<void> {
    const size = await sizeOf(await this.picture(companyId, id));
    const saved = await this.database.withCompany(companyId, (tx) =>
      tx
        .update(trainingPictures)
        .set({ marks, ...size })
        .where(eq(trainingPictures.id, id))
        .returning({ id: trainingPictures.id }),
    );
    if (saved.length === 0) throw new NotFoundException();
  }

  /** It does not teach anything, or it shows someone who did not accept. */
  async discard(companyId: string, id: string): Promise<void> {
    await this.database.withCompany(companyId, async (tx) => {
      const gone = await tx
        .delete(trainingPictures)
        .where(eq(trainingPictures.id, id))
        .returning({ id: trainingPictures.id });
      if (gone.length === 0) throw new NotFoundException();
      // Inside: if the store fails, the row stays, and it can be tried again.
      await this.files.remove([trainingKey(companyId, id)]);
    });
  }

  /** Every marked picture, in the format that the training program reads. */
  async take(): Promise<{ name: string; body: Readable }> {
    const marked: Marked[] = [];
    for (const { company_id: companyId, marked: some } of await this.counts()) {
      if (some === 0) continue;
      // Nothing leaves of who left the plant a moment ago.
      await this.training.clean(companyId);
      const found = await this.database.withCompany(companyId, (tx) =>
        tx
          .select()
          .from(trainingPictures)
          .where(and(isNotNull(trainingPictures.marks), isNotNull(trainingPictures.width))),
      );
      for (const { id, personId, marks, width, height, createdAt } of found) {
        if (!marks || !width || !height) continue;
        const day = dayOf(createdAt);
        marked.push({ id, companyId, group: groupOf(personId), marks, width, height, day });
      }
    }
    if (marked.length === 0) throw new NotFoundException();
    const zip = new yazl.ZipFile();
    const body = zip.outputStream as Readable;
    zip.on('error', (error: Error) => body.destroy(error));
    // On its own: the answer already began.
    void this.fill(zip, body, marked);
    return { name: `radarepp-fotos-${today()}.zip`, body };
  }

  private async fill(zip: yazl.ZipFile, body: Readable, marked: Marked[]): Promise<void> {
    const taken: Marked[] = [];
    try {
      for (const one of marked) {
        if (body.destroyed) return;
        let source: Readable;
        try {
          source = (await this.files.readStream(trainingKey(one.companyId, one.id))).body;
        } catch (error) {
          this.logger.error('A training picture could not be read', describeError(error));
          continue;
        }
        const left = () => source.destroy();
        body.once('close', left);
        zip.addReadStream(source, `${one.group}/${one.id}.jpg`, { compress: false });
        await once(source, 'close');
        body.off('close', left);
        taken.push(one);
      }
      for (const group of GROUPS) {
        const list = annotations(taken.filter((one) => one.group === group));
        zip.addBuffer(Buffer.from(JSON.stringify(list)), `${group}/_annotations.coco.json`);
      }
      zip.addBuffer(Buffer.from(about(marked, taken)), 'LEEME.txt');
      zip.end();
    } catch (error) {
      // The browser has to see a download that failed, and not a short file.
      this.logger.error('The training pictures did not finish', describeError(error));
      body.destroy(new Error('The pictures did not finish'));
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

/** https://cocodataset.org/#format-data */
function annotations(pictures: Marked[]) {
  const boxes = pictures.flatMap(({ marks, width, height }, picture) =>
    marks.map(({ item, worn, box: [x, y, w, h] }) => {
      const bbox = [x * width, y * height, w * width, h * height].map((n) => Math.round(n));
      const kind = kinds.indexOf(worn ? item : without[item]) + 1;
      return { image_id: picture + 1, category_id: kind, bbox };
    }),
  );
  return {
    categories: kinds.map((name, i) => ({ id: i + 1, name, supercategory: 'none' })),
    images: pictures.map(({ id, width, height }, i) => ({
      id: i + 1,
      file_name: `${id}.jpg`,
      width,
      height,
    })),
    annotations: boxes.map((one, i) => {
      const [, , width = 0, height = 0] = one.bbox;
      return { id: i + 1, ...one, area: width * height, iscrowd: 0 };
    }),
  };
}

function about(marked: Marked[], taken: Marked[]): string {
  const oldest = marked.map(({ day }) => day).sort()[0] ?? today();
  const lines = GROUPS.map(
    (group) => `- ${group}: ${taken.filter((one) => one.group === group).length}`,
  );
  return `Fotos de las estaciones de RadarEPP, marcadas para entrenar.
Descargadas el ${written(today())}.

BORRÁ ESTA COPIA A MÁS TARDAR EL ${written(addDays(oldest, TRAINING_DAYS)).toUpperCase()}.
Ese día vence la foto más vieja. Antes de cada entrenamiento descargalas otra vez y borrá la copia
anterior: así salen también las de quien retiró su permiso.

Fotos
${lines.join('\n')}
${taken.length < marked.length ? `\nNo se pudieron leer: ${marked.length - taken.length}\n` : ''}
Todas las de una persona van en un solo grupo. Las marcas están en formato COCO.
Se ve la cara de las personas: guardala solo en la computadora donde se entrena.
`;
}
