import { DrizzleQueryError } from 'drizzle-orm';
import type { Request } from 'express';
import { InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { expect, test } from 'vitest';
import { describeError, isPoolFull } from '../src/db/errors.js';
import { NetworkLimit } from '../src/profile/network-limit.js';

test('the records say which query failed, and never the data it carried', () => {
  const cause = Object.assign(new Error('invalid value: Ana Inventada'), { code: '22021' });
  const error = new DrizzleQueryError(
    'insert into people (name) values ($1)',
    ['Ana Inventada'],
    cause,
  );
  const written = describeError(error);
  expect(written).toContain('22021');
  expect(written).toContain('insert into people');
  expect(written).not.toContain('Ana Inventada');
});

test('a full pool is not a failure of the query', () => {
  const full = new Error('timeout exceeded when trying to connect');
  expect(isPoolFull(full)).toBe(true);
  expect(isPoolFull(new DrizzleQueryError('select 1', [], full))).toBe(true);
  expect(isPoolFull(new Error('something else'))).toBe(false);
});

test('a failure of the server does not count as a wrong PIN', async () => {
  const limit = new NetworkLimit(20);
  const request = { get: () => '10.0.0.1' } as unknown as Request;
  const fail = (error: Error) => limit.signIn(request, () => Promise.reject(error)).catch(() => 0);
  for (let i = 0; i < 30; i++) await fail(new InternalServerErrorException());
  expect(await limit.signIn(request, () => Promise.resolve('in'))).toBe('in');
  for (let i = 0; i < 20; i++) await fail(new UnauthorizedException());
  await expect(limit.signIn(request, () => Promise.resolve('in'))).rejects.toThrow(
    'Too many tries',
  );
});
