import type { Lesson, Question } from '@radarepp/schema';
import recordings from './recordings.json';
import { asked, spoken } from './ready-courses.js';

const files: Record<string, string | undefined> = recordings;

/** Only while it says exactly what was recorded: a voice must not contradict the text. */
const recordingOf = (text: string) => {
  const file = files[text];
  return file && `/narration/${file}`;
};

export const narrationOf = (lesson: Lesson) => recordingOf(spoken(lesson));

export const questionNarrationOf = (question: Pick<Question, 'text' | 'options'>) =>
  recordingOf(asked(question));
