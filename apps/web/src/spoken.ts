import type { Lesson, Question } from '@radarepp/schema';

const positions = ['Primera', 'Segunda', 'Tercera', 'Cuarta'];
const listed = (options: string[]) =>
  options.map((option, i) => `${positions[i]} opción: ${option}.`);

/** Without an end, the voice runs into the next line. */
const ended = (text: string) => (/[?!]$/.test(text) ? text : `${text}.`);

type Spoken = Pick<Lesson, 'title' | 'text' | 'doTip' | 'dontTip' | 'activity'>;

/** What the voice says in a lesson, one line for each pause. */
export const spoken = ({ title, text, doTip, dontTip, activity }: Spoken) => {
  const rest = activity
    ? // The advice shows once it is done.
      [
        activity.ask,
        ...(activity.kind === 'choose' ? activity.options.map((one) => ended(one.text)) : []),
      ]
    : [doTip && `Sí: ${doTip}`, dontTip && `No: ${dontTip}`];
  return [ended(title), text, ...rest].filter(Boolean).join('\n');
};

/** What it says after each thing someone does. */
export const explanations = ({ activity }: Spoken): string[] => {
  if (!activity) return [];
  if (activity.kind === 'choose') return activity.options.map(({ then }) => then);
  if (activity.kind === 'find') return activity.spots.map(({ then }) => then);
  if (activity.kind === 'sort') return activity.items.map(({ then }) => then);
  return [activity.then];
};

/** What the voice says in a question. It never says which option is right. */
export const asked = ({ text, options }: Pick<Question, 'text' | 'options'>) =>
  [text, ...listed(options)].join('\n');
