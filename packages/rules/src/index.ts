/**
 * Who passes. Written once, without dependencies, and run by the server and by the phone at the
 * gate, which may have no signal. A day is written `2026-12-29`, so days compare as text.
 */

/** What a contractor can be asked for. */
export const PAPERS = ['work_risk', 'liability', 'ccss', 'payroll'] as const;
export type Paper = (typeof PAPERS)[number];

/** What stops a contractor because of their company or their permit. */
export const PERMIT_PROBLEMS = [...PAPERS, 'not_on_payroll', 'not_started', 'ended'] as const;
export type PermitProblem = (typeof PERMIT_PROBLEMS)[number];

export const REASONS = [
  ...PERMIT_PROBLEMS,
  'no_permit',
  'induction_missing',
  'induction_expired',
  'course_missing',
  'course_expired',
  'no_equipment_chosen',
  'equipment_missing',
  'equipment_expired',
] as const;

export interface Reason {
  code: (typeof REASONS)[number];
  /** Of the course or the equipment. */
  name?: string | undefined;
}

export interface Permit {
  startsOn: string;
  endsOn: string;
  /** Only what the company is asked for, with the date of the approved one. */
  papers: { kind: Paper; expiresOn: string | null }[];
  onPayroll: boolean;
}

export interface Subject {
  inductionExpiresOn: string | null;
  /**
   * Only the ones needed to enter. A phone may still have a list from before there were courses,
   * and that one brings none.
   */
  courses?: { name: string; expiresOn: string | null }[] | undefined;
  /** What the position needs. */
  equipment: { name: string; expiresOn: string | null }[];
  /** Null for the plant's own people, who need none. */
  permits: Permit[] | null;
}

export interface Decision {
  passes: boolean;
  reasons: Reason[];
}

/** Every plant is in Costa Rica: its days begin and end there, wherever this runs. */
export const TIME_ZONE = 'America/Costa_Rica';

/** The calendar day there. */
export function dayOf(moment: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(moment);
}

/** Everything still works on the day it expires. */
export function stateOn(expiresOn: string | null, day: string): 'missing' | 'expired' | 'valid' {
  if (expiresOn === null) return 'missing';
  return expiresOn < day ? 'expired' : 'valid';
}

export function permitProblems(permit: Permit, day: string): PermitProblem[] {
  const problems: PermitProblem[] = permit.papers
    .filter(({ expiresOn }) => stateOn(expiresOn, day) !== 'valid')
    .map(({ kind }) => kind);
  const asksPayroll = permit.papers.some(({ kind }) => kind === 'payroll');
  // Without a payroll, that is already the problem.
  if (asksPayroll && !problems.includes('payroll') && !permit.onPayroll)
    problems.push('not_on_payroll');
  if (day < permit.startsOn) problems.push('not_started');
  if (day > permit.endsOn) problems.push('ended');
  return problems;
}

/** One good permit is enough for someone who works for two companies. */
function contractorReasons(permits: Permit[], day: string): Reason[] {
  const [best] = permits
    .map((permit) => permitProblems(permit, day))
    .sort((a, b) => a.length - b.length);
  return best ? best.map((code) => ({ code })) : [{ code: 'no_permit' }];
}

export function decide(
  { permits, inductionExpiresOn, courses = [], equipment }: Subject,
  day: string,
): Decision {
  const reasons: Reason[] = permits ? contractorReasons(permits, day) : [];
  const induction = stateOn(inductionExpiresOn, day);
  if (induction !== 'valid') reasons.push({ code: `induction_${induction}` });
  for (const { name, expiresOn } of courses) {
    const state = stateOn(expiresOn, day);
    if (state !== 'valid') reasons.push({ code: `course_${state}`, name });
  }
  if (equipment.length === 0) reasons.push({ code: 'no_equipment_chosen' });
  for (const { name, expiresOn } of equipment) {
    const state = stateOn(expiresOn, day);
    if (state !== 'valid') reasons.push({ code: `equipment_${state}`, name });
  }
  return { passes: reasons.length === 0, reasons };
}
