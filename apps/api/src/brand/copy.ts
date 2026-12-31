import { type Topic, yes } from '../copies/topic.js';
import { companyBrands } from './schema.js';

/** The logo itself came from them. */
export const brandTopic: Topic = {
  name: 'Marca',
  tables: ['company_brands'],
  columns: [
    ['Color', 0.3],
    ['Tiene logo', 0.3],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select({ color: companyBrands.color, logoId: companyBrands.logoId })
        .from(companyBrands)
        .orderBy(companyBrands.companyId)
        .limit(limit)
        .offset(offset)
    ).map(({ color, logoId }) => [color ?? '', yes(logoId !== null)]),
};
