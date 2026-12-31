// Adds the recorded voice of the library. Without a recording, prints what has to be recorded.
// node infra/narration/add.mjs <folder with the new recordings>
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { asked, explanations, spoken } from '../../apps/web/src/spoken.ts';

// "Mike - Warm, Deep & Smooth", from the ElevenLabs voice library.
const VOICE = 'zpQNO3iiCSokg5wc4RGZ';
const folder = new URL('../../apps/web/public/narration/', import.meta.url);
const list = new URL('../../apps/web/src/recordings.json', import.meta.url);
const recorded = process.argv[2] ?? '.';

const courses = new URL('../../apps/api/src/induction/library/', import.meta.url);
const library = [];
for (const file of readdirSync(courses)) {
  library.push(...Object.values(await import(new URL(file, courses).href)));
}

const recordings = {};
const missing = [];
const texts = library.flatMap(({ content }) => [
  ...content.lessons.flatMap((lesson) => [spoken(lesson), ...explanations(lesson)]),
  ...content.questions.map(asked),
]);
for (const text of texts) {
  // A new text is a new file, so no phone keeps the previous voice.
  const file = `${createHash('sha256').update(`${VOICE}\n${text}`).digest('hex').slice(0, 12)}.mp3`;
  const source = join(recorded, file);
  if (existsSync(source)) copyFileSync(source, new URL(file, folder));
  else if (!existsSync(new URL(file, folder))) missing.push(`${file}\n${text}`);
  recordings[text] = file;
}

if (missing.length) {
  console.log(missing.join('\n\n'));
  process.exitCode = 1;
} else {
  for (const file of readdirSync(folder)) {
    if (!Object.values(recordings).includes(file)) rmSync(new URL(file, folder));
  }
  writeFileSync(list, `${JSON.stringify(recordings, null, 2)}\n`);
}
