import type { InferenceSession } from 'onnxruntime-node';
import { type Box, cropSquare, type Picture, stretch, toPlanes } from './image.ts';
import { loadModel, run } from './models.ts';

// The steps and the limits are the ones its authors publish with the model:
// https://huggingface.co/infra-intelligence/ppe-rfdetr-small
const SIZE = 512;
const HEAD_SIZE = 224;
const [PERSON, HEAD, VEST] = [0, 1, 2];
const LIMITS = { person: 0.4, part: 0.3, helmet: 0.5 };
/** Between these two, the model is not sure. Ours, until there are pictures to measure it. */
const DOUBTS = { helmet: [0.2, 0.8], vest: [0.15, 0.5] } as const;

export interface Found {
  kind: number;
  box: Box;
  score: number;
}

const middle = ([left, top, right, bottom]: Box) =>
  [(left + right) / 2, (top + bottom) / 2] as const;

/** If the middle of a part is in that strip of the person, with a tenth of room around. */
function isIn(part: Box, [left, top, right, bottom]: Box, from: number, to: number): boolean {
  const [x, y] = middle(part);
  const [width, height] = [right - left, bottom - top];
  return (
    x >= left - width / 10 &&
    x <= right + width / 10 &&
    y >= top + (from - 0.1) * height &&
    y <= top + to * height
  );
}

const best = (found: Found[]) => found.toSorted((a, b) => b.score - a.score)[0];

/** The one in front is the tallest. The others are only passing by. */
export function inFront(
  found: Found[],
): { person: Box; head: Box; vest: boolean; vestScore: number } | undefined {
  const person = found
    .filter(({ kind, score }) => kind === PERSON && score >= LIMITS.person)
    .toSorted((a, b) => b.box[3] - b.box[1] - (a.box[3] - a.box[1]))[0]?.box;
  if (!person) return undefined;
  const parts = found.filter(({ score }) => score >= LIMITS.part);
  const head = best(parts.filter(({ kind, box }) => kind === HEAD && isIn(box, person, 0, 0.35)));
  const vest = best(
    found.filter(({ kind, box }) => kind === VEST && isIn(box, person, 0.15, 0.75)),
  );
  const vestScore = vest?.score ?? 0;
  const [left, top, right, bottom] = person;
  // Without a head in sight, where it should be.
  const side = Math.min((right - left) * 0.7, (bottom - top) * 0.2);
  const x = (left + right) / 2;
  return {
    person,
    head: head?.box ?? [x - side / 2, top, x + side / 2, top + side],
    vest: vestScore >= LIMITS.part,
    vestScore,
  };
}

const isBetween = (score: number, [from, to]: readonly [number, number]) =>
  score >= from && score <= to;

/** What the model answered without being sure. */
export const doubtsOf = (scores: { helmet: number; vest: number }) =>
  (['helmet', 'vest'] as const).filter((item) => isBetween(scores[item], DOUBTS[item]));

/** The head with some room around, as a square. */
export function aroundHead([left, top, right, bottom]: Box): Box {
  const half = (Math.max(right - left, bottom - top) * 1.3) / 2;
  const [x, y] = middle([left, top, right, bottom]);
  return [x - half, y - half, x + half, y + half];
}

export interface Look {
  equipment: ('helmet' | 'vest')[];
  doubts: ('helmet' | 'vest')[];
  /** Where the person is, and how it was decided. Null when there is nobody. */
  details: { person: Box; head: Box; helmet: number; limit: number } | null;
}

export class EquipmentModel {
  private readonly parts: InferenceSession;
  private readonly heads: InferenceSession;

  private constructor(parts: InferenceSession, heads: InferenceSession) {
    this.parts = parts;
    this.heads = heads;
  }

  static async load(): Promise<EquipmentModel> {
    return new EquipmentModel(
      await loadModel('ppe_rfdetr_small_v1.onnx'),
      await loadModel('ppe_head_cls_v1.onnx'),
    );
  }

  /** What the person in front is wearing, and how it was decided. */
  async look(picture: Picture): Promise<Look> {
    const small = toPlanes(stretch(picture, SIZE, SIZE));
    const { dets6 = new Float32Array() } = await run(this.parts, small, [1, 3, SIZE, SIZE]);
    const found: Found[] = [];
    for (let i = 0; i + 5 < dets6.length; i += 6) {
      const [left = 0, top = 0, right = 0, bottom = 0, score = 0, kind = 0] = dets6.subarray(i);
      const { width, height } = picture;
      const box: Box = [left * width, top * height, right * width, bottom * height];
      found.push({ kind: Math.round(kind), box, score });
    }
    const person = inFront(found);
    if (!person) return { equipment: [], doubts: [], details: null };
    const head = await cropSquare(picture, aroundHead(person.head), HEAD_SIZE);
    const shape = [1, 3, HEAD_SIZE, HEAD_SIZE];
    const { p_helmet: answer } = await run(this.heads, toPlanes(head), shape);
    const helmet = answer?.[0] ?? 0;
    return {
      equipment: [
        ...(helmet >= LIMITS.helmet ? (['helmet'] as const) : []),
        ...(person.vest ? (['vest'] as const) : []),
      ],
      doubts: doubtsOf({ helmet, vest: person.vestScore }),
      details: { person: person.person, head: person.head, helmet, limit: LIMITS.helmet },
    };
  }
}
