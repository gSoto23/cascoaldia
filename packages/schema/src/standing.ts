import { decide } from '@radarepp/rules';
import type { Permits } from './contractors.js';
import type { Person } from './people.js';

/** From here on, something is about to expire. */
export const SOON = 30;

const day = (value: string) => Date.parse(`${value}T00:00:00Z`);

export const daysUntil = (value: string, today: string) => (day(value) - day(today)) / 86_400_000;

type Expiration = 'missing' | 'expired' | 'soon' | 'good';

export function expiration(expiresOn: string | null, today: string): Expiration {
  if (!expiresOn) return 'missing';
  const days = daysUntil(expiresOn, today);
  if (days < 0) return 'expired';
  return days <= SOON ? 'soon' : 'good';
}

export const isMissing = ({ expiresOn }: { expiresOn: string | null }, today: string) =>
  ['missing', 'expired'].includes(expiration(expiresOn, today));

/** The worst thing about the person's equipment. `unknown` when the position asks for none. */
export function overall(person: Person, today: string): 'unknown' | 'missing' | 'soon' | 'good' {
  if (person.equipment.length === 0) return 'unknown';
  if (person.equipment.some((item) => isMissing(item, today))) return 'missing';
  const soon = person.equipment.some((item) => expiration(item.expiresOn, today) === 'soon');
  return soon ? 'soon' : 'good';
}

/** Something of the person is about to expire, and nothing of the equipment is missing. */
export const expiresSoon = (person: Person, today: string) => {
  const state = overall(person, today);
  return (
    state === 'soon' ||
    (state !== 'missing' &&
      [person.inductionExpiresOn, ...person.courses.map((course) => course.expiresOn)].some(
        (day) => expiration(day, today) === 'soon',
      ))
  );
};

/** The first day something of the person expires. What has no date goes last. */
export const nextExpiration = (person: Person, today: string) =>
  [person.inductionExpiresOn, ...[...person.courses, ...person.equipment].map((i) => i.expiresOn)]
    .filter((day) => day !== null && day >= today)
    .reduce<string>((first, day) => (day && day < first ? day : first), '9999');

export const needsInduction = (person: Person, today: string) =>
  isMissing({ expiresOn: person.inductionExpiresOn }, today);

/** The ones that do not let them in. */
export const stoppingCourses = (person: Person, today: string) =>
  person.courses.filter((course) => course.required && isMissing(course, today));

/** The same rule of the gate. The permits are only the ones of this person. */
export const isReady = (person: Person, permits: Permits['permits'], today: string) =>
  decide(
    {
      inductionExpiresOn: person.inductionExpiresOn,
      courses: person.courses.filter((course) => course.required),
      equipment: person.equipment.map(({ id, expiresOn }) => ({ name: id, expiresOn })),
      permits: person.kind === 'plant' ? null : permits,
    },
    today,
  ).passes;

/** What a person can be filtered by with one touch. */
export const personStates = {
  missing: (person: Person, today: string) => overall(person, today) === 'missing',
  induction: needsInduction,
  course: (person: Person, today: string) =>
    person.courses.some((course) => isMissing(course, today)),
  soon: expiresSoon,
  unknown: (person: Person, today: string) => overall(person, today) === 'unknown',
  contractor: (person: Person) => person.kind === 'contractor',
  photo: (person: Person) => person.proposedPhotoId !== null,
};
export type PersonState = keyof typeof personStates;
export const PERSON_STATES = Object.keys(personStates) as PersonState[];
