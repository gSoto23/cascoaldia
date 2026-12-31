import { MAX_AUDIO_MEGABYTES, MAX_VIDEO_MEGABYTES, type Media } from '@radarepp/schema';
import { base } from './base.js';

/** A person plays it with a ticket, and a manager with their session. */
export const mediaAddress = (media: Media & { ticket?: string }) =>
  media.ticket
    ? `${base}/api/lesson-media/${media.ticket}`
    : `${base}/api/course-media/${media.id}`;

const largest = { video: MAX_VIDEO_MEGABYTES, audio: MAX_AUDIO_MEGABYTES };
const SCAN = 4 * 1024 * 1024;

/** Why a file cannot be used, before spending minutes sending it. */
export async function problemOf(file: File, kind: Media['kind']): Promise<string | undefined> {
  if (file.size > largest[kind] * 1024 * 1024) {
    const long = kind === 'video' ? ' Grabá uno más corto, de un minuto o menos.' : '';
    return `El archivo pesa más de ${largest[kind]} MB.${long}`;
  }
  if (kind === 'audio') return undefined;
  // Its description is at the start or at the end, and says how it was recorded.
  const read = async (part: Blob) => new TextDecoder('latin1').decode(await part.arrayBuffer());
  const ends = (await read(file.slice(0, SCAN))) + (await read(file.slice(-SCAN)));
  if (/hvc1|hev1/.test(ends)) {
    return 'Muchos celulares no pueden ver ese video. En el iPhone, entrá a Ajustes, Cámara, Formatos, escogé «Más compatible» y grabalo otra vez.';
  }
  return undefined;
}
