import { TIME_ZONE } from '@radarepp/rules';
import { sql } from 'drizzle-orm';

/** The moment a day begins in Costa Rica. */
export const startOf = (day: string) => sql`(${day}::timestamp at time zone ${TIME_ZONE})`;
