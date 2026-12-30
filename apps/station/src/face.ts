import type { InferenceSession } from 'onnxruntime-node';
import { colorAt, type Picture, stretch, toPlanes } from './image.ts';
import { loadModel, run } from './models.ts';

type Point = [number, number];
export interface Face {
  /** Eyes, nose and corners of the mouth, from the left of the picture. */
  points: Point[];
  width: number;
  score: number;
}

// YuNet finds it and SFace describes it, with the steps of OpenCV:
// https://github.com/opencv/opencv_zoo/tree/main/models
const FIND_SIZE = 640;
const SURE = 0.8;
const SIZE = 112;
/** Two pictures of the same person look at least this much alike, says OpenCV. */
export const SAME = 0.363;

/** Where the points of a face go, for the model to compare it. */
const PLACES: Point[] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

/** The turn, the size and the place that best take some points to the others. */
export function fit(from: Point[], to: Point[]) {
  const mean = (points: Point[], axis: 0 | 1) =>
    points.reduce((sum, point) => sum + point[axis], 0) / points.length;
  const [fromX, fromY, toX, toY] = [mean(from, 0), mean(from, 1), mean(to, 0), mean(to, 1)];
  let [along, across, spread] = [0, 0, 0];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i] ?? [0, 0];
    const [dx, dy, du, dv] = [x - fromX, y - fromY, u - toX, v - toY];
    along += dx * du + dy * dv;
    across += dx * dv - dy * du;
    spread += dx * dx + dy * dy;
  });
  const [a, b] = [along / spread, across / spread];
  return { a, b, x: toX - a * fromX + b * fromY, y: toY - b * fromX - a * fromY };
}

/** The face straight and at the size of the model. */
export function straighten(picture: Picture, points: Point[]): Picture {
  const { a, b, x: moveX, y: moveY } = fit(points, PLACES);
  const size = a * a + b * b;
  const face = new Uint8Array(SIZE * SIZE * 3);
  for (let v = 0; v < SIZE; v++) {
    for (let u = 0; u < SIZE; u++) {
      const [du, dv] = [u - moveX, v - moveY];
      const [x, y] = [(a * du + b * dv) / size, (a * dv - b * du) / size];
      for (let color = 0; color < 3; color++) {
        face[(v * SIZE + u) * 3 + color] = colorAt(picture, x, y, color);
      }
    }
  }
  return { data: face, width: SIZE, height: SIZE };
}

/** How much two descriptions point the same way: 1 is the same. */
export function likeness(one: Float32Array, other: Float32Array): number {
  let [both, first, second] = [0, 0, 0];
  one.forEach((value, i) => {
    const against = other[i] ?? 0;
    both += value * against;
    first += value * value;
    second += against * against;
  });
  return both / Math.sqrt(first * second);
}

export class FaceModel {
  private readonly finder: InferenceSession;
  private readonly describer: InferenceSession;

  private constructor(finder: InferenceSession, describer: InferenceSession) {
    this.finder = finder;
    this.describer = describer;
  }

  static async load(): Promise<FaceModel> {
    return new FaceModel(
      await loadModel('face_detection_yunet_2023mar.onnx'),
      await loadModel('face_recognition_sface_2021dec.onnx'),
    );
  }

  /** The face in front, which is the widest. */
  async find(picture: Picture): Promise<Face | undefined> {
    const small = stretch(picture, ...this.sizeOf(picture));
    const scale = picture.width / small.width;
    // The model wants a square: the rest stays black.
    const square = new Uint8Array(FIND_SIZE * FIND_SIZE * 3);
    for (let row = 0; row < small.height; row++) {
      const start = row * small.width * 3;
      square.set(small.data.subarray(start, start + small.width * 3), row * FIND_SIZE * 3);
    }
    const input = toPlanes({ data: square, width: FIND_SIZE, height: FIND_SIZE }, 'bgr');
    const answers = await run(this.finder, input, [1, 3, FIND_SIZE, FIND_SIZE]);

    let front: Face | undefined;
    for (const step of [8, 16, 32]) {
      const read = (name: string) => answers[`${name}_${step}`] ?? new Float32Array();
      const [is, there, box, marks] = [read('cls'), read('obj'), read('bbox'), read('kps')];
      const columns = FIND_SIZE / step;
      is.forEach((value, i) => {
        const score = Math.sqrt(Math.max(0, value) * Math.max(0, there[i] ?? 0));
        const width = Math.exp(box[i * 4 + 2] ?? 0) * step * scale;
        if (score < SURE || width * score <= (front ? front.width * front.score : 0)) return;
        const [column, row] = [i % columns, Math.floor(i / columns)];
        const points = PLACES.map((_, n): Point => [
          ((marks[i * 10 + n * 2] ?? 0) + column) * step * scale,
          ((marks[i * 10 + n * 2 + 1] ?? 0) + row) * step * scale,
        ]);
        front = { points, width, score };
      });
    }
    return front;
  }

  /** How much alike the faces of two pictures are. Undefined when one has no face. */
  async compare(one: Picture, other: Picture): Promise<number | undefined> {
    const [first, second] = [await this.describe(one), await this.describe(other)];
    return first && second && likeness(first, second);
  }

  private async describe(picture: Picture): Promise<Float32Array | undefined> {
    const face = await this.find(picture);
    if (!face) return undefined;
    const input = toPlanes(straighten(picture, face.points), 'rgb');
    return Object.values(await run(this.describer, input, [1, 3, SIZE, SIZE]))[0];
  }

  private sizeOf({ width, height }: Picture): [number, number] {
    const scale = FIND_SIZE / Math.max(width, height);
    return [Math.round(width * scale), Math.round(height * scale)];
  }
}
