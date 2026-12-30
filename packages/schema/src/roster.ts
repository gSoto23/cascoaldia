import { z } from 'zod';
import { permitsSchema } from './contractors.js';
import { daySchema } from './equipment.js';
import { peopleSchema, personSchema } from './people.js';
import { PERSON_STATES } from './standing.js';

/** How many lines a list brings at a time. */
export const PAGE = 50;

/** The query of an address arrives as text. */
export const pageSchema = z.coerce.number().int().min(1).max(100_000).default(1);
export const searchSchema = z.string().trim().max(120).default('');

export const rosterQuerySchema = z.object({
  /** Everyone by name; who waits for the manager, the most urgent first; or who receives equipment. */
  view: z.enum(['all', 'pending', 'deliver']).default('all'),
  search: searchSchema,
  state: z.enum(PERSON_STATES).optional(),
  position: z.uuid().optional(),
  /** The equipment they do not have. */
  lacking: z.uuid().optional(),
  page: pageSchema,
  size: z.coerce.number().int().min(1).max(PAGE).default(PAGE),
});
export type RosterQuery = z.infer<typeof rosterQuerySchema>;

/** One page of the people, and how all of them are. */
export const rosterSchema = peopleSchema.extend({
  /** Of everyone still here, whatever was searched. */
  total: z.int(),
  ready: z.int(),
  counts: z.record(z.enum(PERSON_STATES), z.int()),
  /** Someone cannot enter because of a course. */
  courseStops: z.boolean(),
  /** Of the view, before searching. */
  inView: z.int(),
  found: z.int(),
  /** The last one, when fewer were found than the page that was asked for. */
  page: z.int(),
  /** Only of the people of this page. */
  permits: permitsSchema.shape.permits,
});
export type Roster = z.infer<typeof rosterSchema>;

/** Only what is printed. */
export const badgesSchema = z.object({
  people: z.array(
    personSchema.pick({ id: true, name: true, kind: true, photoId: true, badgeCode: true }).extend({
      position: z.string(),
    }),
  ),
});
export type Badges = z.infer<typeof badgesSchema>;

export const badgeCodeSchema = z.object({ code: z.string().min(1).max(100) });
/** Null when it was cancelled, or was never of this company. */
export const badgeOwnerSchema = z.object({
  owner: personSchema.pick({ id: true, name: true, kind: true }).nullable(),
});
export type BadgeOwner = z.infer<typeof badgeOwnerSchema>;

export const ENTRY_RESULTS = ['passed', 'stopped'] as const;
export const entriesQuerySchema = z.object({
  day: daySchema.optional(),
  result: z.enum(ENTRY_RESULTS).optional(),
  page: pageSchema,
});
export type EntriesQuery = z.infer<typeof entriesQuerySchema>;
