import { dayOf, decide } from '@radarepp/rules';
import { expect, test } from 'vitest';
import { cases, DAY } from './cases.js';

test.each(cases)('$name', ({ subject, reasons }) => {
  expect(decide(subject, DAY)).toEqual({ passes: reasons.length === 0, reasons });
});

test('the day changes at midnight in Costa Rica', () => {
  expect(dayOf(new Date('2026-05-11T05:59:59Z'))).toBe('2026-05-10');
  expect(dayOf(new Date('2026-05-11T06:00:00Z'))).toBe('2026-05-11');
});
