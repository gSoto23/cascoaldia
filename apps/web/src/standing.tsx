import { decide } from '@radarepp/rules';
import {
  type Permits,
  type Person,
  requirementName,
  type RequirementState,
} from '@radarepp/schema';
import type { ReactNode } from 'react';
import { expiration, ExpirationSign, ExpirationText } from './expiration.js';

/** What stops a contractor, in few words. One good permit is enough for someone with two. */
export function stoppedBy(person: Person, permits: Permits['permits']): string | undefined {
  if (person.kind === 'plant') return undefined;
  if (permits.some((permit) => permit.problems.length === 0)) return undefined;
  const problems = permits.flatMap((permit) => permit.problems);
  if (problems.length === 0) return 'Sin autorización';
  if (problems.some((problem) => problem in requirementName)) return 'Su empresa no está al día';
  return problems.includes('not_on_payroll') ? 'No está en la planilla' : 'Fuera de las fechas';
}

export const needsInduction = (person: Person, today: string) =>
  ['missing', 'expired'].includes(expiration(person.inductionExpiresOn, today));

/** The same rule of the gate. */
export const isReady = (person: Person, permits: Permits['permits'], today: string) =>
  decide(
    {
      inductionExpiresOn: person.inductionExpiresOn,
      courses: person.courses.filter((course) => course.required),
      equipment: person.equipment.map(({ id, expiresOn }) => ({ name: id, expiresOn })),
      permits:
        person.kind === 'plant' ? null : permits.filter((permit) => permit.personId === person.id),
    },
    today,
  ).passes;

/** The worst thing about the papers of a company. */
export function standing(requirements: RequirementState[], today: string) {
  if (requirements.some((one) => one.state !== 'valid')) return 'stop';
  const soon = requirements.some((one) => expiration(one.expiresOn, today) === 'soon');
  return soon ? 'warn' : 'go';
}

interface LineProps {
  requirement: RequirementState;
  today: string;
  /** Goes under the date. */
  children?: ReactNode;
  action: ReactNode;
}

export function RequirementLine({ requirement, today, children, action }: LineProps) {
  const { kind, expiresOn } = requirement;
  return (
    <div className="line">
      <ExpirationSign expiresOn={expiresOn} today={today} size={40} missing="Falta" />
      <span className="grow">
        <b>{requirementName[kind]}</b>
        <ExpirationText expiresOn={expiresOn} today={today} missing="Falta" />
        {children}
      </span>
      {action}
    </div>
  );
}
