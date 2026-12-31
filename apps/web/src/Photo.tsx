import type { Person } from '@radarepp/schema';
import { base } from './base.js';

type Subject = Pick<Person, 'id' | 'name' | 'photoId'>;

export const initials = (name: string) =>
  name
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0])
    .join('');

interface Props {
  person: Subject;
  size: number;
  full?: boolean;
  /** Loads at once. Printing needs it: paper does not scroll. */
  eager?: boolean;
}

/** The photo, or the initials until there is one. */
export function Photo({ person, size, full, eager }: Props) {
  const style = { width: size, height: size, fontSize: size * 0.37 };
  if (!person.photoId) {
    return (
      <span className="photo" style={style} aria-hidden="true">
        {initials(person.name)}
      </span>
    );
  }
  // The photo id only makes the browser ask again when the photo changes.
  const path = `${base}/api/people/${person.id}/photo${full ? '' : '/small'}?v=${person.photoId}`;
  return (
    <img className="photo" style={style} src={path} alt="" loading={eager ? 'eager' : 'lazy'} />
  );
}

/** Cuts and shrinks it here, so the original never leaves the phone. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  return draw(await createImageBitmap(file), 800, 1000);
}

/** Keeps the whole sheet, large enough to read it. */
export async function shrinkSheet(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
  return draw(image, Math.round(image.width * scale), Math.round(image.height * scale));
}

/** Keeps what is transparent. */
export async function shrinkLogo(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const size = [Math.round(image.width * scale), Math.round(image.height * scale)] as const;
  return draw(image, ...size, 'image/png');
}

/** Fills the canvas with the image, and cuts what does not fit. */
function draw(
  image: ImageBitmap,
  canvasWidth: number,
  canvasHeight: number,
  type = 'image/jpeg',
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  canvas
    .getContext('2d')
    ?.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  image.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not write the photo'));
      },
      type,
      0.85,
    );
  });
}
