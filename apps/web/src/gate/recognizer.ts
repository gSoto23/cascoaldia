import { type Seen, STATION_SEES } from '@radarepp/schema';
import { z } from 'zod';

/** What the program of the station answers about one picture. */
const answerSchema = z.object({
  /** Of the person in front. Empty when there is nobody. */
  equipment: z.array(z.enum(STATION_SEES)),
});

/** Asks the program that runs in the station itself. This picture never leaves it. */
export async function look(picture: Blob): Promise<Seen[]> {
  const response = await fetch('/station/look', {
    method: 'POST',
    body: picture,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`The station could not look: ${response.status}`);
  return answerSchema.parse(await response.json()).equipment;
}

/** What the camera shows right now. */
export async function takePicture(video: HTMLVideoElement): Promise<Blob | undefined> {
  if (video.readyState < video.HAVE_CURRENT_DATA) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d')?.drawImage(video, 0, 0);
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(blob ?? undefined);
      },
      'image/jpeg',
      0.9,
    );
  });
}
