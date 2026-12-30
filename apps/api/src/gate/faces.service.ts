import {
  CompareFacesCommand,
  type ComparedFace,
  InvalidParameterException,
  RekognitionClient,
} from '@aws-sdk/client-rekognition';
import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Database } from '../db/database.js';
import { ENV, type Env } from '../env.js';
import { PeopleService } from '../people/people.service.js';
import { PinsService } from '../profile/pins.service.js';
import type { Phone } from './phones.service.js';
import { StationService } from './station.service.js';

/** From 0 to 100, how sure Amazon has to be. */
const ALIKE = 95;
/** Each one costs. Enough for a line of people, not for a stolen station. */
const MAX_A_MINUTE = 30;

const height = (face?: ComparedFace) => face?.BoundingBox?.Height ?? 0;

/** If the person in front is the one of the photo. Who is behind does not count. */
export async function isSame(
  client: RekognitionClient,
  photo: Buffer,
  picture: Buffer,
): Promise<boolean> {
  try {
    const { FaceMatches = [], UnmatchedFaces = [] } = await client.send(
      new CompareFacesCommand({
        SourceImage: { Bytes: photo },
        TargetImage: { Bytes: picture },
        SimilarityThreshold: ALIKE,
      }),
    );
    const matched = Math.max(0, ...FaceMatches.map(({ Face }) => height(Face)));
    return matched > 0 && UnmatchedFaces.every((face) => height(face) < matched);
  } catch (error) {
    // Amazon says it like this when one of them has no face.
    if (error instanceof InvalidParameterException) return false;
    throw error;
  }
}

/** Compares a face with Amazon, only where the plant and the person said yes. It keeps nothing. */
@Injectable()
export class FacesService implements OnApplicationShutdown {
  private readonly client: RekognitionClient | undefined;
  /** In memory: there is one server. */
  private readonly asked = new Map<string, number[]>();

  constructor(
    @Inject(ENV) env: Env,
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(StationService) private readonly stations: StationService,
    @Inject(PinsService) private readonly pins: PinsService,
  ) {
    if (!env.FACES_KEY) return;
    this.client = new RekognitionClient({
      region: env.FILES_REGION,
      credentials: { accessKeyId: env.FACES_KEY, secretAccessKey: env.FACES_SECRET },
      ...(env.FACES_ENDPOINT && { endpoint: env.FACES_ENDPOINT }),
      maxAttempts: 2,
      requestHandler: { requestTimeout: 6000, throwOnRequestTimeout: true },
    });
  }

  /** Without a key, no station asks for a face. */
  get ready(): boolean {
    return this.client !== undefined;
  }

  async confirm({ companyId, phoneId }: Phone, personId: string, picture: Buffer) {
    const agreed = await this.database.withCompany(
      companyId,
      async (tx) =>
        (await this.stations.read(tx)).face && (await this.pins.facesAllowed(tx)).has(personId),
    );
    if (!this.client || !agreed) throw new NotFoundException();
    this.count(phoneId);
    const photo = await this.people.photo(companyId, personId, 'full');
    return { same: await isSame(this.client, photo, picture) };
  }

  private count(phoneId: string): void {
    const now = Date.now();
    const recent = (this.asked.get(phoneId) ?? []).filter((at) => at > now - 60_000);
    if (recent.length >= MAX_A_MINUTE) {
      throw new HttpException('Too many faces', HttpStatus.TOO_MANY_REQUESTS);
    }
    this.asked.set(phoneId, [...recent, now]);
  }

  onApplicationShutdown(): void {
    this.client?.destroy();
  }
}
