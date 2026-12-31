import type { MediaKind } from '@radarepp/schema';

/** How many bytes it takes to know what a file is. */
export const SIGNATURE_BYTES = 12;

/** By what the file is, never by its name. The browser gets only these types. */
export function mediaType(start: Buffer, kind: MediaKind): string | undefined {
  const at = (from: number, to: number) => start.subarray(from, to).toString('latin1');
  // MP4, also as an iPhone or a recorder names it.
  if (at(4, 8) === 'ftyp') return `${kind}/mp4`;
  if (at(0, 4) === '\x1aE\xdf\xa3') return `${kind}/webm`;
  if (kind === 'video') return undefined;
  if (at(0, 3) === 'ID3' || (start[0] === 0xff && ((start[1] ?? 0) & 0xe6) === 0xe2)) {
    return 'audio/mpeg';
  }
  if (at(0, 4) === 'RIFF' && at(8, 12) === 'WAVE') return 'audio/wav';
  if (at(0, 4) === 'OggS') return 'audio/ogg';
  return undefined;
}
