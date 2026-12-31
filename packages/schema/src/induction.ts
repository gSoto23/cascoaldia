import { z } from 'zod';
import { daySchema, pictureSchema } from './equipment.js';

/** Exams of one course that a person can take in a day: a link must not fill the database. */
export const MAX_ATTEMPTS_A_DAY = 10;

/** About a minute of a phone's video. Larger ones are slow to open in a plant. */
export const MAX_VIDEO_MEGABYTES = 100;
export const MAX_AUDIO_MEGABYTES = 20;
/** Of all the videos and audios of a company together. */
export const MAX_MEDIA_GIGABYTES = 5;
/** What a company can turn into voice in a month: it costs by the letter. */
export const MAX_SPOKEN_A_MONTH = 15_000;

const text = (max: number) => z.string().trim().min(1).max(max);
const tip = z.string().trim().max(160);

/** Contractors take their own course when there is one, and the plant's when there is not. */
export const audienceSchema = z.enum(['plant', 'contractor']);
export type Audience = z.infer<typeof audienceSchema>;

/** Drawings of a situation. Only lessons have them: equipment is a single object. */
export const situationSchema = z.enum([
  'forklift-distance',
  'forklift-blind',
  'forklift-turn',
  'forklift-route',
  'forklift-signal',
  'forklift-load',
  'forklift-report',
  'day-gate',
  'day-map',
  'day-shortcut',
  'day-signs',
  'day-cut',
  'day-odd',
  'epp-helmets',
  'epp-inspect',
  'epp-tasks',
  'epp-earplug',
  'epp-drill',
  'epp-spare',
  'hazard-hunt',
  'hazard-hunt-two',
  'hazard-cable',
  'hazard-report',
  'hazard-near',
  'hazard-levels',
  'quake-start',
  'quake-cover',
  'quake-racks',
  'quake-exit',
  'quake-meeting',
  'quake-help',
  'fire-start',
  'fire-decide',
  'fire-extinguisher',
  'fire-use',
  'fire-kinds',
  'fire-smoke',
  'load-plan',
  'load-box',
  'load-route',
  'load-lift',
  'load-team',
  'load-twinge',
  'chem-bottle',
  'chem-label',
  'chem-symbols',
  'chem-mix',
  'chem-eye',
  'chem-spill',
  'machine-jam',
  'machine-points',
  'machine-guard',
  'machine-who',
  'machine-stop',
  'machine-lock',
  'heat-morning',
  'heat-water',
  'heat-signs',
  'heat-emergency',
  'heat-confused',
  'heat-first-aid',
]);
export type Situation = z.infer<typeof situationSchema>;

export const mediaKindSchema = z.enum(['video', 'audio']);
export type MediaKind = z.infer<typeof mediaKindSchema>;

/** What the plant uploaded, or the voice made from its text. */
export const mediaSchema = z.object({
  id: z.uuid(),
  kind: mediaKindSchema,
  /** Exactly what the voice says. Missing when a person recorded it. */
  says: z.string().max(1500).optional(),
});
export type Media = z.infer<typeof mediaSchema>;

export const speechInputSchema = z.object({ text: text(1500) });
export type SpeechInput = z.infer<typeof speechInputSchema>;

/** The drawings of the labels of chemicals that the library teaches. */
export const chemicalSymbolSchema = z.enum(['flame', 'corrosion', 'skull', 'health']);
export type ChemicalSymbol = z.infer<typeof chemicalSymbolSchema>;

/** What someone does in a lesson to learn it. It is practice: a mistake explains, and costs nothing. */
export const activitySchema = z.discriminatedUnion('kind', [
  /** Decide in a situation, and see what comes of it. */
  z.object({
    kind: z.literal('choose'),
    ask: text(300),
    options: z
      .array(z.object({ text: text(160), right: z.boolean(), then: text(300) }))
      .min(2)
      .max(4),
  }),
  /** Touch places of the drawing. The coordinates are the ones of the drawing. */
  z.object({
    kind: z.literal('find'),
    ask: text(300),
    /** To explore an object: the places are marked from the start. */
    marked: z.boolean(),
    spots: z
      .array(
        z.object({
          x: z.number(),
          y: z.number(),
          size: z.number().min(24).max(90).default(30),
          name: text(80),
          then: text(300),
        }),
      )
      .min(2)
      .max(6),
  }),
  z.object({
    kind: z.literal('sort'),
    ask: text(300),
    groups: z.array(text(40)).min(2).max(3),
    items: z
      .array(
        z.object({
          text: text(120),
          symbol: chemicalSymbolSchema.optional(),
          group: z.int().min(0).max(2),
          then: text(300),
        }),
      )
      .min(3)
      .max(8),
  }),
  /** The steps are written in their right order. */
  z.object({
    kind: z.literal('order'),
    ask: text(300),
    steps: z.array(text(120)).min(3).max(6),
    then: text(300),
  }),
]);
export type Activity = z.infer<typeof activitySchema>;

const lessonFields = z.object({
  title: text(80),
  picture: z.enum([...pictureSchema.options, ...situationSchema.options]),
  text: z.string().trim().max(1000),
  doTip: tip,
  dontTip: tip,
  media: mediaSchema.optional(),
  activity: activitySchema.optional(),
});
/** A video, an audio or something to do can explain it without a text. */
export const lessonSchema = lessonFields.refine(
  ({ text, media, activity }) => text !== '' || media || activity,
);
export type Lesson = z.infer<typeof lessonSchema>;

export const questionSchema = z
  .object({
    text: text(300),
    options: z.array(text(160)).min(2).max(4),
    /** Which option is right, from 0. It never travels to the person who answers. */
    answer: z.int().min(0),
  })
  .refine(({ options, answer }) => answer < options.length)
  .refine(({ options }) => new Set(options).size === options.length);
export type Question = z.infer<typeof questionSchema>;

export const courseContentSchema = z
  .object({
    lessons: z.array(lessonSchema).min(1).max(20),
    questions: z.array(questionSchema).min(1).max(20),
    /** Right answers needed to pass. */
    minCorrect: z.int().min(1),
    validDays: z.int().min(1).max(3650),
  })
  .refine(({ questions, minCorrect }) => minCorrect <= questions.length);
export type CourseContent = z.infer<typeof courseContentSchema>;

export const courseInputSchema = z.object({
  /** The version it was written over, or 0. Two people editing at once do not erase each other. */
  replaces: z.int().min(0),
  content: courseContentSchema,
});
export type CourseInput = z.infer<typeof courseInputSchema>;

/** What was published last. */
const versionSchema = z.object({
  number: z.int(),
  publishedOn: daySchema,
  publishedBy: z.string(),
  content: courseContentSchema,
});
export const courseSchema = versionSchema.extend({ audience: audienceSchema });
export type Course = z.infer<typeof courseSchema>;

/** Which course: one of the inductions, or the id of another one. */
export const courseKeySchema = z.union([audienceSchema, z.uuid()]);
export type CourseKey = z.infer<typeof courseKeySchema>;

/** Who takes a course. It can also be given to one person. */
export const assignmentSchema = z.object({
  /** Without it nobody passes the gate. */
  required: z.boolean(),
  /** The whole plant, also the contractors. Then the positions do not matter. */
  everyone: z.boolean().default(false),
  positionIds: z.array(z.uuid()).max(500),
});
export type Assignment = z.infer<typeof assignmentSchema>;

export const extraCourseInputSchema = z.object({
  name: text(80),
  ...assignmentSchema.shape,
});
export type ExtraCourseInput = z.infer<typeof extraCourseInputSchema>;

/** The courses of a position, besides the induction. */
export const positionCoursesSchema = z.object({ courseIds: z.array(z.uuid()).max(500) });
export type PositionCourses = z.infer<typeof positionCoursesSchema>;

export const extraCourseSchema = extraCourseInputSchema.extend({
  id: z.uuid(),
  /** Which one of the library. Null for those the plant writes. */
  library: z.string().nullable(),
  /** Nobody is asked for it until it is published. */
  published: versionSchema.nullable(),
});
export type ExtraCourse = z.infer<typeof extraCourseSchema>;

export const coursesSchema = z.object({
  /** The inductions. */
  courses: z.array(courseSchema),
  extra: z.array(extraCourseSchema),
  /** If a text can be turned into voice here. */
  speech: z.boolean(),
});
export type Courses = z.infer<typeof coursesSchema>;

/** A finished course of RadarEPP. Nobody edits it. */
export const libraryCourseSchema = z.object({
  /** Never changes, also when the name does. */
  key: z.string(),
  name: z.string(),
  about: z.string(),
  content: courseContentSchema,
});
export type LibraryCourse = z.infer<typeof libraryCourseSchema>;
export const librarySchema = z.object({ courses: z.array(libraryCourseSchema) });
export type Library = z.infer<typeof librarySchema>;

/** One exam, as the manager sees it. It is never changed. */
export const attemptSchema = z.object({
  id: z.uuid(),
  /** Null for the induction. */
  course: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  takenOn: daySchema,
  version: z.int(),
  correct: z.int(),
  total: z.int(),
  /** Only when it was passed. */
  expiresOn: daySchema.nullable(),
  correction: z.object({ reason: z.string(), correctedBy: z.string() }).nullable(),
});
export type Attempt = z.infer<typeof attemptSchema>;

/** The exact questions of that day, with what the person chose. */
export const attemptDetailSchema = attemptSchema.extend({
  person: z.object({ id: z.uuid(), name: z.string() }),
  questions: z.array(questionSchema.and(z.object({ chosen: z.int() }))),
});
export type AttemptDetail = z.infer<typeof attemptDetailSchema>;

/** What someone reads and answers, without the right answers. */
export const courseMaterialSchema = z.object({
  versionId: z.uuid(),
  lessons: z.array(
    lessonFields.extend({
      /** A phone cannot send its token when it plays a file, so each one brings its own ticket. */
      media: mediaSchema.extend({ ticket: z.string() }).optional(),
    }),
  ),
  questions: z.array(z.object({ text: z.string(), options: z.array(z.string()) })),
  minCorrect: z.int(),
});
export type CourseMaterial = z.infer<typeof courseMaterialSchema>;

export const workerAccessSchema = z.object({
  today: daySchema,
  position: z.string(),
  expiresOn: daySchema.nullable(),
  /** The induction. */
  course: courseMaterialSchema.nullable(),
  /** The other ones they were given. */
  courses: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      required: z.boolean(),
      expiresOn: daySchema.nullable(),
      material: courseMaterialSchema,
    }),
  ),
});
export type WorkerAccess = z.infer<typeof workerAccessSchema>;

export const examInputSchema = z.object({
  /** Chosen by the phone, so sending it twice saves it once. */
  id: z.uuid(),
  versionId: z.uuid(),
  answers: z.array(z.int().min(0).max(3)).min(1).max(20),
});
export type ExamInput = z.infer<typeof examInputSchema>;

export const examResultSchema = z.object({
  correct: z.int(),
  total: z.int(),
  expiresOn: daySchema.nullable(),
  /** Positions of the questions to review. It does not say which option was right. */
  missed: z.array(z.int()),
});
export type ExamResult = z.infer<typeof examResultSchema>;
