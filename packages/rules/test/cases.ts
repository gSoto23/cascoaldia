import type { Permit, Reason, Subject } from '@radarepp/rules';

/** The day of every case. */
export const DAY = '2026-05-10';
const BEFORE = '2026-05-09';
const AFTER = '2026-05-11';

/** One way each part can be, and what the rule has to say about it. */
interface Part<T> {
  is: string;
  value: T;
  reasons: Reason[];
}

const inductions: Part<string | null>[] = [
  { is: 'induction never passed', value: null, reasons: [{ code: 'induction_missing' }] },
  { is: 'induction expired', value: BEFORE, reasons: [{ code: 'induction_expired' }] },
  { is: 'induction on its last day', value: DAY, reasons: [] },
  { is: 'induction valid', value: AFTER, reasons: [] },
];

const lift = (expiresOn: string | null) => ({ name: 'Montacargas', expiresOn });
const heights = (expiresOn: string | null) => ({ name: 'Alturas', expiresOn });

const courses: Part<Subject['courses']>[] = [
  { is: 'no courses', value: undefined, reasons: [] },
  { is: 'courses valid', value: [lift(DAY), heights(AFTER)], reasons: [] },
  {
    is: 'one course missing and one expired',
    value: [lift(null), heights(BEFORE)],
    reasons: [
      { code: 'course_missing', name: 'Montacargas' },
      { code: 'course_expired', name: 'Alturas' },
    ],
  },
];

const helmet = (expiresOn: string | null) => ({ name: 'Casco', expiresOn });
const gloves = (expiresOn: string | null) => ({ name: 'Guantes', expiresOn });
const noGloves: Reason = { code: 'equipment_missing', name: 'Guantes' };
const oldHelmet: Reason = { code: 'equipment_expired', name: 'Casco' };

const equipment: Part<Subject['equipment']>[] = [
  { is: 'no equipment chosen', value: [], reasons: [{ code: 'no_equipment_chosen' }] },
  { is: 'all the equipment', value: [helmet(DAY), gloves(AFTER)], reasons: [] },
  { is: 'one thing missing', value: [helmet(AFTER), gloves(null)], reasons: [noGloves] },
  { is: 'one thing expired', value: [helmet(BEFORE), gloves(AFTER)], reasons: [oldHelmet] },
  {
    is: 'everything wrong',
    value: [helmet(BEFORE), gloves(null)],
    reasons: [oldHelmet, noGloves],
  },
];

const good: Permit = {
  startsOn: DAY,
  endsOn: DAY,
  papers: [
    { kind: 'work_risk', expiresOn: DAY },
    { kind: 'liability', expiresOn: AFTER },
    { kind: 'ccss', expiresOn: AFTER },
    { kind: 'payroll', expiresOn: AFTER },
  ],
  onPayroll: true,
};
const withPaper = (kind: string, expiresOn: string | null): Permit => ({
  ...good,
  papers: good.papers.map((paper) => (paper.kind === kind ? { ...paper, expiresOn } : paper)),
});
const ended: Permit = { ...good, startsOn: BEFORE, endsOn: BEFORE };
const twoProblems: Permit = { ...ended, papers: withPaper('ccss', null).papers };

const permits: Part<Subject['permits']>[] = [
  { is: 'from the plant', value: null, reasons: [] },
  { is: 'without permit', value: [], reasons: [{ code: 'no_permit' }] },
  { is: 'with a good permit', value: [good], reasons: [] },
  { is: 'asked for no papers', value: [{ ...good, papers: [], onPayroll: false }], reasons: [] },
  ...good.papers.flatMap(({ kind }) => [
    { is: `${kind} missing`, value: [withPaper(kind, null)], reasons: [{ code: kind }] },
    { is: `${kind} expired`, value: [withPaper(kind, BEFORE)], reasons: [{ code: kind }] },
  ]),
  {
    is: 'not on the payroll',
    value: [{ ...good, onPayroll: false }],
    reasons: [{ code: 'not_on_payroll' }],
  },
  {
    is: 'without payroll, and so not on it',
    value: [{ ...withPaper('payroll', null), onPayroll: false }],
    reasons: [{ code: 'payroll' }],
  },
  {
    is: 'too early',
    value: [{ ...good, startsOn: AFTER, endsOn: AFTER }],
    reasons: [{ code: 'not_started' }],
  },
  { is: 'too late', value: [ended], reasons: [{ code: 'ended' }] },
  {
    is: 'several problems',
    value: [twoProblems],
    reasons: [{ code: 'ccss' }, { code: 'ended' }],
  },
  { is: 'two companies, one good', value: [twoProblems, good], reasons: [] },
  // Says the shortest way to solve it.
  { is: 'two companies, none good', value: [twoProblems, ended], reasons: [{ code: 'ended' }] },
];

export interface Case {
  name: string;
  subject: Subject;
  reasons: Reason[];
}

/** Every combination. The tests run them on the server and in the browser of the phone. */
export const cases: Case[] = permits.flatMap((permit) =>
  inductions.flatMap((induction) =>
    courses.flatMap((course) =>
      equipment.map((things) => ({
        name: [permit.is, induction.is, course.is, things.is].join(', '),
        subject: {
          permits: permit.value,
          inductionExpiresOn: induction.value,
          courses: course.value,
          equipment: things.value,
        },
        reasons: [...permit.reasons, ...induction.reasons, ...course.reasons, ...things.reasons],
      })),
    ),
  ),
);
