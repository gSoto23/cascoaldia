// Records the lessons of the ready courses that have no voice yet. Only their text leaves here.
// SPEECH_KEY=... node infra/narration/record.mjs
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readyCourses, spoken } from '../../apps/web/src/ready-courses.ts';

const VOICE = 'es-CR-MariaNeural';
const REGION = 'eastus';
const folder = new URL('../../apps/web/public/narration/', import.meta.url);
const list = new URL('../../apps/web/src/recordings.json', import.meta.url);

const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

async function record(text) {
  const key = process.env.SPEECH_KEY;
  if (!key) throw new Error('Missing SPEECH_KEY');
  const lines = text.split('\n').map(escape).join('<break time="500ms"/>');
  const response = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'node',
    },
    body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-CR"><voice name="${VOICE}"><prosody rate="-4%">${lines}</prosody></voice></speak>`,
  });
  if (!response.ok) throw new Error(`Speech answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

const existing = new Set(readdirSync(folder));
const recordings = {};
for (const lesson of readyCourses.flatMap(({ content }) => content.lessons)) {
  const text = spoken(lesson);
  // A new text is a new file, so no phone keeps the previous voice.
  const file = `${createHash('sha256').update(`${VOICE}\n${text}`).digest('hex').slice(0, 12)}.mp3`;
  if (!existing.has(file)) writeFileSync(new URL(file, folder), await record(text));
  recordings[text] = file;
  console.log(file, lesson.title);
}
for (const file of existing) {
  if (!Object.values(recordings).includes(file)) rmSync(new URL(file, folder));
}
writeFileSync(list, `${JSON.stringify(recordings, null, 2)}\n`);
