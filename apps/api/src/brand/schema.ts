import { sql } from 'drizzle-orm';
import { check, customType, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { companyId } from '../access/schema.js';

const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

/** How an account looks on paper. One row for each one, once it chooses something. */
export const companyBrands = pgTable(
  'company_brands',
  {
    companyId: companyId().primaryKey(),
    color: text(),
    logoId: uuid('logo_id'),
    /** PNG on white. Small, and read inside the transaction of each report. */
    logo: bytes(),
  },
  (t) => [
    check('a_logo_has_an_id', sql`(${t.logo} is null) = (${t.logoId} is null)`),
    check('a_logo_is_small', sql`octet_length(${t.logo}) <= 500000`),
  ],
).enableRLS();
