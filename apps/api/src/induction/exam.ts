import type { CourseContent, ExamResult } from '@radarepp/schema';
import { addDays } from '../today.js';

/** Counts the right answers. Passing lasts what the version said that day. */
export function grade(
  { questions, minCorrect, validDays }: CourseContent,
  answers: number[],
  day: string,
): ExamResult {
  const missed = questions.flatMap(({ answer }, i) => (answers[i] === answer ? [] : [i]));
  const correct = questions.length - missed.length;
  return {
    correct,
    total: questions.length,
    expiresOn: correct >= minCorrect ? addDays(day, validDays) : null,
    missed,
  };
}
