import { stateOn } from '@radarepp/rules';
import type { Requirement, RequirementState } from '@radarepp/schema';

interface Document {
  id: string;
  kind: Requirement;
  status: 'pending' | 'approved' | 'returned';
  expiresOn: string;
}

/** The approved document that lasts longest. A renewal counts only once it is approved. */
export function currentDocument<T extends Document>(documents: T[], kind: Requirement) {
  return documents
    .filter((document) => document.kind === kind && document.status === 'approved')
    .reduce<T | undefined>(
      (best, document) => (best && best.expiresOn >= document.expiresOn ? best : document),
      undefined,
    );
}

export function requirementStates(
  requirements: Requirement[],
  documents: Document[],
  today: string,
): RequirementState[] {
  return requirements.map((kind) => {
    const expiresOn = currentDocument(documents, kind)?.expiresOn ?? null;
    return { kind, state: stateOn(expiresOn, today), expiresOn };
  });
}
