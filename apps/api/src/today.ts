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

/** Both days count. Only for a column that holds a day. */
export const daysBetween = (column: PgColumn, { from, to }: Range) =>
  and(gte(column, from), lte(column, to));
