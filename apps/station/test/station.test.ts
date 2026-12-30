import { expect, test } from 'vitest';
import { aroundHead, type Found, inFront } from '../src/equipment.ts';
import { cropSquare } from '../src/image.ts';

const person: Found = { kind: 0, box: [100, 0, 300, 1000], score: 0.9 };

test('a vest counts only on the body of the person in front', () => {
  const vest: Found = { kind: 2, box: [120, 200, 280, 500], score: 0.8 };
  const carried: Found = { ...vest, box: [120, 850, 280, 990] };
  const behind: Found[] = [
    { kind: 0, box: [600, 0, 700, 400], score: 0.95 },
    { ...vest, box: [610, 100, 690, 200] },
  ];
  expect(inFront([person, vest])?.vest).toBe(true);
  expect(inFront([person, carried])?.vest).toBe(false);
  expect(inFront([person, ...behind])?.vest).toBe(false);
  expect(inFront([person, { ...vest, score: 0.2 }])?.vest).toBe(false);
  expect(inFront([{ ...person, score: 0.3 }, vest])).toBeUndefined();
});

test('looks for the head at the top when it was not found', () => {
  const head: Found = { kind: 1, box: [160, 20, 240, 120], score: 0.7 };
  expect(inFront([person, head])?.head).toEqual(head.box);
  expect(inFront([person])?.head).toEqual([130, 0, 270, 140]);
  expect(aroundHead([160, 20, 240, 120])).toEqual([135, 5, 265, 135]);
});

test('what is outside of the picture is black', async () => {
  const white = { data: new Uint8Array(4 * 4 * 3).fill(255), width: 4, height: 4 };
  const { data } = await cropSquare(white, [-2, -2, 2, 2], 4);
  expect([data[0], data[data.length - 1]]).toEqual([0, 255]);
  const apart = await cropSquare(white, [10, 10, 14, 14], 4);
  expect(Math.max(...apart.data)).toBe(0);
});
