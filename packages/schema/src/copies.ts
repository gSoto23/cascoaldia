import { z } from 'zod';

/** Everything of the account in one file, and who took it. */
export const accountCopiesSchema = z.object({
  copies: z.array(z.object({ id: z.uuid(), takenAt: z.iso.datetime(), takenBy: z.string() })),
});
export type AccountCopies = z.infer<typeof accountCopiesSchema>;
