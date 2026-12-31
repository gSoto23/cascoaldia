import type { Assignment, CourseContent, CourseKey, Lesson } from '@radarepp/schema';
import { base } from './base.js';

/** A lesson being written. Its key follows it when it moves, and never leaves this device. */
export type Written = Lesson & { key: string };

export interface Draft extends Omit<CourseContent, 'lessons'> {
  name: string;
  lessons: Written[];
  assignment: Assignment;
}

const place = (course: CourseKey) => `course-draft:${base}:${course}`;

/** What was being written over this same version, on this device. */
export function draftOf(course: CourseKey, version: number): Draft | undefined {
  try {
    const kept = JSON.parse(localStorage.getItem(place(course)) ?? 'null') as {
      version: number;
      draft: Draft;
    } | null;
    return kept?.version === version ? kept.draft : undefined;
  } catch {
    return undefined;
  }
}

export function keepDraft(course: CourseKey, version: number, draft: Draft): void {
  try {
    localStorage.setItem(place(course), JSON.stringify({ version, draft }));
  } catch {
    // Without room it is lost if the page closes, and publishing still works.
  }
}

export function forgetDraft(course: CourseKey): void {
  localStorage.removeItem(place(course));
}
