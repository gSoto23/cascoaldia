import type { Lesson } from '@radarepp/schema';
import recordings from './recordings.json';
import { spoken } from './ready-courses.js';

const files: Record<string, string | undefined> = recordings;

/** Only while the lesson says exactly what was recorded: a voice must not contradict the text. */
export const narrationOf = (lesson: Lesson) => {
  const file = files[spoken(lesson)];
  return file && `/narration/${file}`;
};
