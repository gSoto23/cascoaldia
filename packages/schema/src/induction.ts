import { z } from 'zod';
import { daySchema, pictureSchema } from './equipment.js';

const text = (max: number) => z.string().trim().min(1).max(max);
const tip = z.string().trim().max(160);

/** Contractors take their own course when there is one, and the plant's when there is not. */
export const audienceSchema = z.enum(['plant', 'contractor']);
export type Audience = z.infer<typeof audienceSchema>;

export const lessonSchema = z.object({
  title: text(80),
  picture: pictureSchema,
  text: text(1000),
  doTip: tip,
  dontTip: tip,
});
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

export const courseSchema = z.object({
  audience: audienceSchema,
  number: z.int(),
  publishedOn: daySchema,
  publishedBy: z.string(),
  content: courseContentSchema,
});
export type Course = z.infer<typeof courseSchema>;

/** The last version of each course. */
export const coursesSchema = z.object({ courses: z.array(courseSchema) });
export type Courses = z.infer<typeof coursesSchema>;

/** One exam, as the manager sees it. It is never changed. */
export const attemptSchema = z.object({
  id: z.uuid(),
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

/** What someone sees with their personal link: their own things, without the right answers. */
export const workerAccessSchema = z.object({
  today: daySchema,
  plant: z.string(),
  name: z.string(),
  position: z.string(),
  expiresOn: daySchema.nullable(),
  course: z
    .object({
      versionId: z.uuid(),
      lessons: z.array(lessonSchema),
      questions: z.array(z.object({ text: z.string(), options: z.array(z.string()) })),
      minCorrect: z.int(),
    })
    .nullable(),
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
