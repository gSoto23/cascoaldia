import { dayOf } from '@radarepp/rules';
import type { Range } from '@radarepp/schema';
import { and, gte, lte } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

export { dayOf };

export const today = () => dayOf(new Date());

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * From Monday to Friday, without counting the first day. Holidays are not taken out, so a date
 * may come a day early but never late.
 */
export function addWorkingDays(day: string, days: number): string {
  let last = day;
  for (let left = days; left > 0;) {
    last = addDays(last, 1);
    if (![0, 6].includes(new Date(`${last}T00:00:00Z`).getUTCDay())) left -= 1;
  }
  return last;
}

/** Both days count. Only for a column that holds a day. */
export const daysBetween = (column: PgColumn, { from, to }: Range) =>
  and(gte(column, from), lte(column, to));
