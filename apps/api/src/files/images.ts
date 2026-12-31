import { ConflictException } from '@nestjs/common';
import type { Conflict } from '@radarepp/schema';
import sharp from 'sharp';

// One thread per image: the server has little memory, and libuv already queues the rest.
sharp.concurrency(1);
sharp.cache(false);

const rejected = (code: Conflict['code']) => new ConflictException({ code } satisfies Conflict);

/** Opens only the format we asked for, and gives up on absurd dimensions. */
async function open(input: Buffer, format: 'jpeg' | 'png') {
  const image = sharp(input, { limitInputPixels: 25_000_000, failOn: 'error' });
  const metadata = await image.metadata().catch(() => undefined);
  if (metadata?.format !== format) throw rejected('IMAGE_REJECTED');
  return image;
}

/** Draws the photo again, which drops the location and any other hidden data. */
export async function cleanPhoto(input: Buffer): Promise<{ full: Buffer; small: Buffer }> {
  const image = (await open(input, 'jpeg')).autoOrient();
  try {
    const full = await image
      .clone()
      .resize(800, 1000, { fit: 'cover', withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    // The face is in the upper part of a portrait.
    const small = await sharp(full)
      .resize(192, 192, { fit: 'cover', position: 'top' })
      .webp({ quality: 80 })
      .toBuffer();
    return { full, small };
  } catch {
    throw rejected('IMAGE_REJECTED');
  }
}

/** Drawn again too, and large enough to see gloves and glasses. */
export async function cleanTraining(input: Buffer): Promise<Buffer> {
  const image = await open(input, 'jpeg');
  try {
    return await image
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
  } catch {
    throw rejected('IMAGE_REJECTED');
  }
}

export async function sizeOf(input: Buffer): Promise<{ width: number; height: number }> {
  const { width, height } = await sharp(input).metadata();
  return { width, height };
}

export interface CleanDocument {
  body: Buffer;
  type: 'application/pdf' | 'image/jpeg';
}

/** A photo is drawn again. A PDF only has to be one: it is never opened inside the app. */
export async function cleanDocument(input: Buffer): Promise<CleanDocument> {
  if (input.subarray(0, 5).toString('latin1') === '%PDF-') {
    return { body: input, type: 'application/pdf' };
  }
  try {
    const body = await (
      await open(input, 'jpeg')
    )
      .autoOrient()
      .resize(2200, 2200, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return { body, type: 'image/jpeg' };
  } catch {
    throw rejected('DOCUMENT_REJECTED');
  }
}

/** On white, as the paper, and without the empty space around it. */
export async function cleanLogo(input: Buffer): Promise<Buffer> {
  const image = (await open(input, 'png')).flatten({ background: '#fff' });
  try {
    const white = await image.png().toBuffer();
    // A white logo, made for a dark background, would leave a hole in the page.
    const [grey] = (await sharp(white).greyscale().stats()).channels;
    if (!grey || grey.min > 200) throw rejected('LOGO_INVISIBLE');
    return await sharp(white)
      .trim({ background: '#fff' })
      .resize(720, 240, { fit: 'inside', withoutEnlargement: true })
      .png({ palette: true })
      .toBuffer();
  } catch (error) {
    throw error instanceof ConflictException ? error : rejected('IMAGE_REJECTED');
  }
}

/** Refuses a blank sheet: a delivery needs a real stroke. */
export async function cleanSignature(input: Buffer): Promise<Buffer> {
  const image = (await open(input, 'png')).flatten({ background: '#fff' }).greyscale();
  try {
    const drawn = image.resize(600, 200, { fit: 'contain', background: '#fff' });
    const png = await drawn.png({ palette: true, colours: 16 }).toBuffer();
    const [grey] = (await sharp(png).stats()).channels;
    if (!grey || grey.min > 128) throw rejected('SIGNATURE_EMPTY');
    return png;
  } catch (error) {
    throw error instanceof ConflictException ? error : rejected('IMAGE_REJECTED');
  }
}
