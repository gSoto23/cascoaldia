import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  type Conflict,
  type CourseContent,
  type CourseMaterial,
  MAX_MEDIA_GIGABYTES,
  MAX_SPOKEN_A_MONTH,
  type Media,
  type MediaKind,
} from '@radarepp/schema';
import { and, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';
import { Database, type Transaction } from '../db/database.js';
import { describeError } from '../db/errors.js';
import { ENV, type Env } from '../env.js';
import { FilesService } from '../files/files.service.js';
import { mediaType, SIGNATURE_BYTES } from './media-type.js';
import { courseMedia, courseVersions } from './schema.js';
import { SpeechService } from './speech.service.js';

/** Long enough to take a course with a break. */
const TICKET_HOURS = 6;
/** An upload that never finished stops holding its place. */
const HOLD = sql`now() - interval '1 hour'`;

const rejected = (code: Conflict['code']) => new ConflictException({ code } satisfies Conflict);
const keyOf = (companyId: string, id: string) => `${companyId}/courses/${id}`;

/** The videos and audios of the lessons. */
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly secret: Buffer;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(Database) private readonly database: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(SpeechService) private readonly speech: SpeechService,
  ) {
    // Its own key: what is signed here opens nothing else.
    this.secret = createHmac('sha256', env.AUTH_SECRET).update('course media').digest();
  }

  /** From the manager's phone straight to the store. */
  async upload(
    companyId: string,
    kind: MediaKind,
    parts: AsyncGenerator<Buffer>,
    size: number,
  ): Promise<Media> {
    let start = Buffer.alloc(0);
    while (start.length < SIGNATURE_BYTES) {
      const next = await parts.next();
      if (next.done) break;
      start = Buffer.concat([start, next.value]);
    }
    const type = mediaType(start, kind);
    if (!type) throw rejected('MEDIA_REJECTED');
    async function* all() {
      yield start;
      for (let next = await parts.next(); !next.done; next = await parts.next()) yield next.value;
    }
    const body = Readable.from(all(), { objectMode: false });
    return this.keep(companyId, { kind, type, size }, (key) =>
      this.files.saveStream(key, body, size, type),
    );
  }

  async speak(companyId: string, text: string): Promise<Media> {
    if (!this.speech.ready) throw new NotFoundException();
    // Its size is known only after paying for it.
    const voice = { kind: 'audio', type: 'audio/mpeg', size: 0, spoken: text.length } as const;
    let size = 0;
    const media = await this.keep(
      companyId,
      voice,
      async (key) => {
        const body = await this.speech.speak(text).catch((error: unknown) => {
          this.logger.error(describeError(error));
          throw rejected('SPEECH_FAILED');
        });
        size = body.length;
        await this.files.save(key, body, voice.type);
      },
      () => size,
    );
    return { ...media, says: text };
  }

  /** Holds the place first: many at once do not pass the limit, nor pay for more. */
  private async keep(
    companyId: string,
    row: { kind: MediaKind; type: string; size: number; spoken?: number },
    save: (key: string) => Promise<void>,
    finalSize = () => row.size,
  ): Promise<Media> {
    const id = await this.database.withCompany(companyId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${companyId}, 1))`);
      const [used] = await tx
        .select({
          bytes: sql<number>`coalesce(sum(${courseMedia.size}), 0)::float8`,
          spoken: sql<number>`coalesce(sum(${courseMedia.spoken}) filter (where ${courseMedia.createdAt} >= date_trunc('month', now())), 0)::int`,
        })
        .from(courseMedia)
        .where(
          or(courseMedia.ready, gte(courseMedia.createdAt, HOLD), sql`${courseMedia.spoken} > 0`),
        );
      if ((used?.bytes ?? 0) + row.size > MAX_MEDIA_GIGABYTES * 1024 ** 3) {
        throw rejected('MEDIA_FULL');
      }
      if (row.spoken && (used?.spoken ?? 0) + row.spoken > MAX_SPOKEN_A_MONTH) {
        throw rejected('SPEECH_FULL');
      }
      const [held] = await tx.insert(courseMedia).values(row).returning({ id: courseMedia.id });
      if (!held) throw new Error('The place was not held');
      return held.id;
    });
    const settle = (change: Partial<typeof courseMedia.$inferInsert>) =>
      this.database.withCompany(companyId, (tx) =>
        tx.update(courseMedia).set(change).where(eq(courseMedia.id, id)),
      );
    try {
      await save(keyOf(companyId, id));
    } catch (error) {
      // The voice may have been paid even if it did not arrive, so its letters stay counted.
      await settle({ size: 0 });
      throw error;
    }
    await settle({ ready: true, size: finalSize() });
    return { id, kind: row.kind };
  }

  /** Only what no published version shows. What someone already learned with stays. */
  async remove(companyId: string, id: string): Promise<void> {
    const removed = await this.database.withCompany(companyId, async (tx) => {
      const uses = await tx.$count(
        courseVersions,
        sql`${courseVersions.content} @> ${JSON.stringify({ lessons: [{ media: { id } }] })}::jsonb`,
      );
      if (uses > 0) return [];
      return tx
        .update(courseMedia)
        .set({ ready: false, size: 0 })
        .where(and(eq(courseMedia.id, id), courseMedia.ready))
        .returning({ id: courseMedia.id });
    });
    if (removed.length > 0) await this.files.remove([keyOf(companyId, id)]);
  }

  /** A course shows only what this company uploaded. */
  async check(tx: Transaction, { lessons }: CourseContent): Promise<void> {
    const wanted = lessons.flatMap(({ media }) => (media ? [media] : []));
    if (wanted.length === 0) return;
    const found = await tx
      .select({ id: courseMedia.id, kind: courseMedia.kind })
      .from(courseMedia)
      .where(
        and(
          inArray(
            courseMedia.id,
            wanted.map(({ id }) => id),
          ),
          courseMedia.ready,
        ),
      );
    const kinds = new Map(found.map(({ id, kind }) => [id, kind]));
    if (wanted.some(({ id, kind }) => kinds.get(id) !== kind)) throw new BadRequestException();
  }

  /** What a phone needs to play one file for some hours. */
  withTickets(companyId: string, lessons: CourseContent['lessons']): CourseMaterial['lessons'] {
    const until = Date.now() + TICKET_HOURS * 3_600_000;
    return lessons.map(({ media, ...lesson }) => {
      if (!media) return lesson;
      const about = `${companyId}.${media.id}.${until}`;
      return { ...lesson, media: { ...media, ticket: `${about}.${this.sign(about)}` } };
    });
  }

  openTicket(ticket: string, range?: string) {
    const [companyId = '', id = '', until = '', signature = ''] = ticket.split('.');
    const right = Buffer.from(this.sign(`${companyId}.${id}.${until}`));
    const given = Buffer.from(signature);
    if (given.length !== right.length || !timingSafeEqual(given, right)) {
      throw new UnauthorizedException();
    }
    if (Number(until) < Date.now()) throw new UnauthorizedException();
    return this.open(companyId, id, range);
  }

  async open(companyId: string, id: string, range?: string) {
    const [found] = await this.database.withCompany(companyId, (tx) =>
      tx
        .select({ type: courseMedia.type })
        .from(courseMedia)
        .where(and(eq(courseMedia.id, id), courseMedia.ready)),
    );
    if (!found) throw new NotFoundException();
    const part = range && /^bytes=\d+-\d*$/.test(range) ? range : undefined;
    return { ...(await this.files.readStream(keyOf(companyId, id), part)), type: found.type };
  }

  private sign(about: string): string {
    return createHmac('sha256', this.secret).update(about).digest('base64url');
  }
}
