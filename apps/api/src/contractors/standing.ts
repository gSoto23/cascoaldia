import type { Requirement, RequirementState, WorkerProblem } from '@casco/schema';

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

/** A document still works on the day it expires. */
export function requirementStates(
  requirements: Requirement[],
  documents: Document[],
  today: string,
): RequirementState[] {
  return requirements.map((kind) => {
    const expiresOn = currentDocument(documents, kind)?.expiresOn ?? null;
    const state = expiresOn === null ? 'missing' : expiresOn < today ? 'expired' : 'valid';
    return { kind, state, expiresOn };
  });
}

interface Permit {
  personId: string;
  startsOn: string;
  endsOn: string;
}

/** What stops one person: a paper of their company, the payroll or the dates. */
export function workerProblems(
  permit: Permit,
  states: RequirementState[],
  onPayroll: ReadonlySet<string>,
  today: string,
): WorkerProblem[] {
  const problems: WorkerProblem[] = states
    .filter(({ state }) => state !== 'valid')
    .map(({ kind }) => kind);
  const payroll = states.find(({ kind }) => kind === 'payroll');
  if (payroll?.state === 'valid' && !onPayroll.has(permit.personId))
    problems.push('not_on_payroll');
  if (today < permit.startsOn) problems.push('not_started');
  if (today > permit.endsOn) problems.push('ended');
  return problems;
}
