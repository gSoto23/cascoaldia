import { type Seen, STATION_SEES } from '@radarepp/schema';
import { z } from 'zod';

/** What the program of the station answers about one picture. */
const answerSchema = z.object({
  /** Of the person in front. Empty when there is nobody. */
  equipment: z.array(z.enum(STATION_SEES)),
  /** If the face is the one of the photo. Null when it was not asked. */
  face: z.boolean().nullable(),
});

export type Target = Seen | 'face';

/** Asks the program that runs in the station itself. The picture never leaves it. */
export async function look(picture: Blob, photo: Blob | undefined): Promise<Set<Target>> {
  // The photo of the badge goes first, and the address says how long it is.
  const response = await fetch(`/station/look?photo=${photo?.size ?? 0}`, {
    method: 'POST',
    body: new Blob(photo ? [photo, picture] : [picture]),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`The station could not look: ${response.status}`);
  const { equipment, face } = answerSchema.parse(await response.json());
  return new Set<Target>([...equipment, ...(face ? (['face'] as const) : [])]);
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
