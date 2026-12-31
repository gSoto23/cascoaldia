import type { ReplacementReason } from '@radarepp/schema';

export const replacementReasons: Record<ReplacementReason, string> = {
  worn: 'Se gastó',
  broken: 'Se dañó',
  lost: 'Se perdió',
  size: 'No le queda bien',
};
