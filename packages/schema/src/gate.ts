import { REASONS } from '@radarepp/rules';
import { z } from 'zod';
import { permitSchema } from './contractors.js';
import { daySchema, type Picture, pictureSchema } from './equipment.js';

/** How long the code that connects a phone works. */
export const PAIRING_MINUTES = 15;

export const phoneInputSchema = z.object({ name: z.string().trim().min(2).max(60) });
export type PhoneInput = z.infer<typeof phoneInputSchema>;

/** The token is shown once, inside a QR. The phone changes it for its own. */
export const pairingSchema = z.object({ token: z.string() });
export type Pairing = z.infer<typeof pairingSchema>;

/** The phones of the guards, as the manager sees them. */
export const phonesSchema = z.object({
  phones: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      connected: z.boolean(),
      lastSeenAt: z.iso.datetime().nullable(),
    }),
  ),
});
export type Phones = z.infer<typeof phonesSchema>;

/** What a phone or a station says about itself, every minute. */
export const deviceReportSchema = z.object({
  kind: z.enum(['phone', 'station']),
  /** Of the page it is running, which may be open since before the last change. */
  version: z.string().max(40),
  /** Of a station: if its camera works. Empty until it tries to open it. */
  camera: z.boolean().nullable(),
  /** Of a station: the model it uses. Empty when its program does not answer. */
  model: z.string().max(80).nullable(),
  /** Entries the server does not have yet. */
  waiting: z.int().min(0).max(1_000_000),
});
export type DeviceReport = z.infer<typeof deviceReportSchema>;

/** For who runs the platform: every phone and station, without anything about the people. */
export const devicesSchema = z.object({
  devices: z.array(
    deviceReportSchema.extend({
      /** Empty until it says it for the first time. */
      kind: deviceReportSchema.shape.kind.nullable(),
      version: z.string().nullable(),
      id: z.uuid(),
      companyId: z.uuid(),
      company: z.string(),
      name: z.string(),
      lastSeenAt: z.iso.datetime(),
      /** `quiet` is a phone that is put away, or a station outside of the hours it is used. */
      status: z.enum(['stopped', 'failing', 'working', 'quiet']),
    }),
  ),
});
export type Devices = z.infer<typeof devicesSchema>;
export type Device = Devices['devices'][number];

export const connectionSchema = z.object({
  token: z.string(),
  plant: z.string(),
  phone: z.string(),
});
export type Connection = z.infer<typeof connectionSchema>;

/** What the camera of a station can recognize today. The person answers for the rest. */
export const STATION_SEES = ['helmet', 'vest'] as const;
export type Seen = (typeof STATION_SEES)[number];

export const isSeen = (picture: Picture): picture is Seen =>
  (STATION_SEES as readonly string[]).includes(picture);

/** What happens without it: an alert, or the person does not pass. */
export const checkSchema = z.enum(['warn', 'block']);
export type Check = z.infer<typeof checkSchema>;

export const stationSettingsSchema = z.object({
  /** Compares the face with the photo of the badge, only of who accepted it. */
  face: z.boolean(),
  /** By kind of equipment. What is not here is not checked. */
  checks: z.partialRecord(pictureSchema, checkSchema),
  /** Keeps the pictures where the model doubted or was wrong. */
  training: z.boolean(),
});
export type StationSettings = z.infer<typeof stationSettingsSchema>;

/** As the manager sees it. Without Amazon here, nobody can turn on the face. */
export const stationStateSchema = stationSettingsSchema.extend({
  faceReady: z.boolean(),
  /** How many are kept now. */
  pictures: z.int(),
});
export type StationState = z.infer<typeof stationStateSchema>;

/** If the person in front of the camera is the one of the badge. */
export const faceAnswerSchema = z.object({ same: z.boolean() });
export type FaceAnswer = z.infer<typeof faceAnswerSchema>;

/** How long a picture is kept to teach the model. Provisional: the lawyer has to approve it. */
export const TRAINING_DAYS = 180;

/** Goes in the address, because the body is the picture itself. */
export const trainingPictureSchema = z.object({
  /** The one of the entry. */
  id: z.uuid(),
  /** The model was not sure, someone says it missed something, or that it saw what was not there. */
  why: z.enum(['doubt', 'missed', 'wrong']),
  saw: z
    .string()
    .transform((names) => names.split(',').filter(Boolean))
    .pipe(z.array(z.enum(STATION_SEES)).max(STATION_SEES.length)),
});
export type TrainingPicture = z.infer<typeof trainingPictureSchema>;

export const trainingPermissionSchema = z.object({
  accepted: z.boolean(),
  withdrawn: z.boolean(),
  pictures: z.int(),
});
export type TrainingPermission = z.infer<typeof trainingPermissionSchema>;
export const trainingAllowedSchema = z.object({ allowed: z.boolean() });

/** What a person marks on a picture, so the model learns it. */
export const MARKED = ['helmet', 'goggles', 'vest', 'gloves', 'boots'] as const;

const part = z.number().min(0).max(1);
export const markSchema = z.object({
  item: z.enum(MARKED),
  /** Without it, the box is where it should be. */
  worn: z.boolean(),
  /** Left, top, width and height, as parts of the picture. */
  box: z
    .tuple([part, part, part, part])
    .refine(([x, y, w, h]) => w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001),
});
export type Mark = z.infer<typeof markSchema>;
export const marksInputSchema = z.object({ marks: z.array(markSchema).min(1).max(40) });
export type MarksInput = z.infer<typeof marksInputSchema>;

/** For who runs the platform. It never says who the person is. */
export const trainingQueueSchema = z.object({
  waiting: z.int(),
  marked: z.int(),
  /** The oldest ones, because they are erased first. */
  pictures: z.array(
    z.object({
      id: z.uuid(),
      companyId: z.uuid(),
      company: z.string(),
      why: trainingPictureSchema.shape.why,
      saw: z.array(z.enum(STATION_SEES)),
      takenAt: z.iso.datetime(),
    }),
  ),
});
export type TrainingQueue = z.infer<typeof trainingQueueSchema>;
export type QueuedPicture = TrainingQueue['pictures'][number];

/** The least a guard needs to decide without signal. */
export const gateListSchema = z.object({
  madeAt: z.iso.datetime(),
  checks: stationSettingsSchema.shape.checks,
  people: z.array(
    z.object({
      id: z.uuid(),
      /** Fingerprint of the badge code. A lost phone does not give away codes to copy. */
      badge: z.string(),
      name: z.string(),
      /** The position, or the companies of a contractor. */
      detail: z.string(),
      photoId: z.uuid().nullable(),
      inductionExpiresOn: daySchema.nullable(),
      /** Only the ones needed to enter. */
      courses: z.array(z.object({ name: z.string(), expiresOn: daySchema.nullable() })),
      equipment: z.array(
        z.object({ name: z.string(), picture: pictureSchema, expiresOn: daySchema.nullable() }),
      ),
      /** The plant uses it, this person accepted it, and there is a photo to compare. */
      face: z.boolean(),
      /** The plant keeps doubtful pictures, and this person accepted it. */
      training: z.boolean(),
      permits: z.array(permitSchema).nullable(),
    }),
  ),
});
export type GateList = z.infer<typeof gateListSchema>;
export type GatePerson = GateList['people'][number];

/** What a station finds. Someone may pass with one of these. */
export const STATION_REASONS = [
  'equipment_not_seen',
  'equipment_not_confirmed',
  'face_not_matched',
  'face_not_checked',
  'camera_failed',
] as const;

/** Besides the rule, what a guard finds or decides. */
export const entryReasonSchema = z.object({
  code: z.enum([
    ...REASONS,
    ...STATION_REASONS,
    'unknown_badge',
    'other_person',
    'not_confirmed',
    /** The guard looked, and the person did not wear it. */
    'equipment_not_worn',
    /** Before, a guard could decide against the station. Kept to read those entries. */
    'let_through',
  ]),
  name: z.string().max(80).optional(),
});
export type EntryReason = z.infer<typeof entryReasonSchema>;

export const entryInputSchema = z.object({
  /** Chosen by the phone, so sending it twice saves it once. */
  id: z.uuid(),
  personId: z.uuid().nullable(),
  passed: z.boolean(),
  reasons: z.array(entryReasonSchema).max(200),
  scannedAt: z.iso.datetime(),
  /** Of the list that decided. */
  listMadeAt: z.iso.datetime(),
});
export type EntryInput = z.infer<typeof entryInputSchema>;

export const MAX_ENTRIES = 200;
export const entriesInputSchema = z.object({
  entries: z.array(entryInputSchema).min(1).max(MAX_ENTRIES),
});
export type EntriesInput = z.infer<typeof entriesInputSchema>;

export const isOfStation = ({ code }: EntryReason) =>
  (STATION_REASONS as readonly string[]).includes(code);

/** Someone passed without something, seen by the station or by the guard. */
export const passedWithAlert = ({ passed, reasons }: Pick<EntryInput, 'passed' | 'reasons'>) =>
  passed && reasons.some((reason) => isOfStation(reason) || reason.code === 'equipment_not_worn');

/** After this, someone stopped by a station and never checked no longer waits. */
export const REVIEW_DAYS = 30;

const stoppedSchema = z.object({
  /** The one of the entry. */
  id: z.uuid(),
  scannedAt: z.iso.datetime(),
  reasons: z.array(entryReasonSchema),
  phone: z.string(),
  person: z.object({ id: z.uuid(), name: z.string() }),
});

export const reviewsSchema = z.object({
  /** The last scan of each person stopped by a station, until one of the team checks it. */
  waiting: z.array(stoppedSchema),
  /** Of today, so the rest of the team sees who did it. */
  done: z.array(stoppedSchema.extend({ by: z.string(), at: z.iso.datetime(), wore: z.boolean() })),
});
export type Reviews = z.infer<typeof reviewsSchema>;

/** If the person was right, and the station was not. */
export const reviewInputSchema = z.object({ wore: z.boolean() });

export const pendingReviewSchema = z.object({
  review: stoppedSchema.pick({ id: true, reasons: true }).nullable(),
});
export type PendingReview = z.infer<typeof pendingReviewSchema>;

/** After this, a list may be wrong and the guard has to ask. */
export const LIST_HOURS = 24;

export const entriesSchema = z.object({
  today: daySchema,
  day: daySchema,
  /** Of the whole day. */
  passed: z.int(),
  stopped: z.int(),
  /** People, not tries: someone who solved it and passed no longer counts. */
  stillStopped: z.int(),
  page: z.int(),
  entries: z.array(
    z.object({
      id: z.uuid(),
      scannedAt: z.iso.datetime(),
      passed: z.boolean(),
      reasons: z.array(entryReasonSchema),
      phone: z.string(),
      /** Null for a badge that is not on the list. */
      person: z.object({ id: z.uuid(), name: z.string() }).nullable(),
      oldList: z.boolean(),
      /** It reached the server more than a day after the scan. Someone should ask why. */
      late: z.boolean(),
    }),
  ),
});
export type Entries = z.infer<typeof entriesSchema>;
