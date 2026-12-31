import type { Lesson, Question } from '@radarepp/schema';

/** What the voice says in a lesson, one line for each pause. */
export const spoken = ({ title, text, doTip, dontTip }: Lesson) =>
  [`${title}.`, text, doTip && `Sí: ${doTip}`, dontTip && `No: ${dontTip}`]
    .filter(Boolean)
    .join('\n');

const positions = ['Primera', 'Segunda', 'Tercera', 'Cuarta'];

/** What the voice says in a question. It never says which option is right. */
export const asked = ({ text, options }: Pick<Question, 'text' | 'options'>) =>
  [text, ...options.map((option, i) => `${positions[i]} opción: ${option}.`)].join('\n');
