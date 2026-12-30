import sharp from 'sharp';

/** Red, green and blue of every point, from left to right and from top to bottom. */
export interface Picture {
  data: Uint8Array;
  width: number;
  height: number;
}

/** Left, top, right and bottom, in points of the picture. */
export type Box = [number, number, number, number];

export async function open(file: Buffer): Promise<Picture> {
  const { data, info } = await sharp(file)
    .rotate()
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** The color at a place between points. What falls outside is black. */
export function colorAt({ data, width, height }: Picture, x: number, y: number, color: number) {
  const [left, top] = [Math.floor(x), Math.floor(y)];
  const [right, down] = [x - left, y - top];
  const at = (column: number, row: number) =>
    column < 0 || row < 0 || column >= width || row >= height
      ? 0
      : (data[(row * width + column) * 3 + color] ?? 0);
  return Math.round(
    at(left, top) * (1 - right) * (1 - down) +
      at(left + 1, top) * right * (1 - down) +
      at(left, top + 1) * (1 - right) * down +
      at(left + 1, top + 1) * right * down,
  );
}

/** Another size, without keeping the proportions, and point by point as the models learned it. */
export function stretch(picture: Picture, width: number, height: number): Picture {
  const data = new Uint8Array(width * height * 3);
  const inside = (value: number, size: number) => Math.min(Math.max(value, 0), size - 1);
  for (let row = 0; row < height; row++) {
    const y = inside(((row + 0.5) * picture.height) / height - 0.5, picture.height);
    for (let column = 0; column < width; column++) {
      const x = inside(((column + 0.5) * picture.width) / width - 0.5, picture.width);
      for (let color = 0; color < 3; color++) {
        data[(row * width + column) * 3 + color] = colorAt(picture, x, y, color);
      }
    }
  }
  return { data, width, height };
}

/** A square of the picture at another size. What falls outside is black. */
export async function cropSquare(
  picture: Picture,
  [left, top, right]: Box,
  size: number,
): Promise<Picture> {
  const side = Math.max(1, Math.round(right - left));
  const [x, y] = [Math.round(left), Math.round(top)];
  const data = new Uint8Array(side * side * 3);
  for (let row = Math.max(0, -y); row < Math.min(side, picture.height - y); row++) {
    const from = Math.max(0, -x);
    const to = Math.min(side, picture.width - x);
    if (to <= from) break;
    const start = ((y + row) * picture.width + x + from) * 3;
    data.set(picture.data.subarray(start, start + (to - from) * 3), (row * side + from) * 3);
  }
  const square = await sharp(data, { raw: { width: side, height: side, channels: 3 } })
    .resize(size, size, { kernel: 'cubic' })
    .raw()
    .toBuffer();
  return { data: square, width: size, height: size };
}

/** As the models want it: each color apart. */
export function toPlanes({ data, width, height }: Picture, order: 'rgb' | 'bgr'): Float32Array {
  const size = width * height;
  const planes = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) {
    for (let color = 0; color < 3; color++) {
      const plane = order === 'rgb' ? color : 2 - color;
      planes[plane * size + i] = data[i * 3 + color] ?? 0;
    }
  }
  return planes;
}
