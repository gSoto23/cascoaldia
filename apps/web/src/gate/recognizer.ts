import { STATION_SEES } from '@radarepp/schema';
import { z } from 'zod';

/** What the program of the station answers about one picture. */
const answerSchema = z.object({
  /** Of the person in front. Empty when there is nobody. */
  equipment: z.array(z.enum(STATION_SEES)),
  /** Where it was not sure. */
  doubts: z.array(z.enum(STATION_SEES)).default([]),
  details: z
    .object({
      /** Left, top, right and bottom, in points of the picture. */
      person: z.tuple([z.number(), z.number(), z.number(), z.number()]),
    })
    .nullish(),
});
type Answer = z.infer<typeof answerSchema>;

/** Asks the program that runs in the station itself. */
export async function look(picture: Blob): Promise<Answer> {
  const response = await fetch('/station/look', {
    method: 'POST',
    body: picture,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`The station could not look: ${response.status}`);
  return answerSchema.parse(await response.json());
}

/** The model of the station. Without an answer, the station cannot see the equipment. */
export async function readModel(): Promise<string | null> {
  try {
    const response = await fetch('/station/state', { signal: AbortSignal.timeout(5000) });
    return z.object({ model: z.string() }).parse(await response.json()).model;
  } catch {
    return null;
  }
}

/** What the camera shows right now. */
export async function takePicture(video: HTMLVideoElement): Promise<Blob | undefined> {
  if (video.readyState < video.HAVE_CURRENT_DATA) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d')?.drawImage(video, 0, 0);
  return toJpeg(canvas);
}

/** Around the person, as a part of their size. */
const ROOM = 0.08;

/** Only the person, so who is behind stays out of the picture as much as possible. */
export async function cropPerson(
  picture: Blob,
  [left, top, right, bottom]: [number, number, number, number],
): Promise<Blob | undefined> {
  const whole = await createImageBitmap(picture);
  const [x, y] = [(right - left) * ROOM, (bottom - top) * ROOM];
  const from = [Math.max(0, left - x), Math.max(0, top - y)] as const;
  const width = Math.min(whole.width, right + x) - from[0];
  const height = Math.min(whole.height, bottom + y) - from[1];
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  canvas
    .getContext('2d')
    ?.drawImage(whole, ...from, width, height, 0, 0, canvas.width, canvas.height);
  whole.close();
  return toJpeg(canvas);
}

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | undefined>((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(blob ?? undefined);
      },
      'image/jpeg',
      0.9,
    );
  });
