import {
  contractorsSchema,
  type Permits,
  type Person,
  type Requirement,
  type RequirementState,
  type WorkerProblem,
} from '@casco/schema';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useData } from './api.js';
import { expiration, ExpirationSign, ExpirationText } from './expiration.js';
import { Icon, Sign } from './signs.js';

export const requirementName: Record<Requirement, string> = {
  work_risk: 'Póliza de riesgos del trabajo',
  liability: 'Póliza de responsabilidad civil',
  ccss: 'Patrono al día con la CCSS',
  payroll: 'Planilla de la CCSS',
};

export const problemText: Record<WorkerProblem, string> = {
  work_risk: 'Su empresa no tiene vigente la póliza de riesgos del trabajo.',
  liability: 'Su empresa no tiene vigente la póliza de responsabilidad civil.',
  ccss: 'Su empresa no ha demostrado estar al día con la CCSS.',
  payroll: 'Su empresa no tiene vigente la planilla de la CCSS.',
  not_on_payroll: 'No aparece en la planilla de su empresa.',
  not_started: 'Su autorización todavía no empieza.',
  ended: 'Su autorización terminó.',
};

/** What stops a contractor, in few words. One good permit is enough for someone with two. */
export function stoppedBy(person: Person, permits: Permits['permits']): string | undefined {
  if (person.kind === 'plant') return undefined;
  if (permits.some((permit) => permit.problems.length === 0)) return undefined;
  const problems = permits.flatMap((permit) => permit.problems);
  if (problems.length === 0) return 'Sin autorización';
  if (problems.some((problem) => problem in requirementName)) return 'Su empresa no está al día';
  return problems.includes('not_on_payroll') ? 'No está en la planilla' : 'Fuera de las fechas';
}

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

/** The way in to the companies on a phone, with what waits for the manager. */
export function ContractorsLine() {
  const { data } = useData(contractorsSchema, '/contractors');
  if (!data) return null;
  const { contractors, today } = data;
  const stopped = contractors.filter((one) => standing(one.requirements, today) === 'stop').length;
  const waiting = contractors.reduce((sum, one) => sum + one.waiting, 0);
  const notes = [
    stopped > 0 && `${stopped} sin documentos al día`,
    waiting > 0 && `${waiting} por revisar`,
  ].filter(Boolean);
  return (
    <Link className="card line narrow" to="/contratistas">
      {stopped > 0 ? (
        <Sign tone="stop" show="cross" size={40} />
      ) : (
        <Icon name="document" size={34} />
      )}
      <span className="grow">
        <b>Empresas contratistas</b>
        <small>
          {notes.join(', ') || (contractors.length > 0 ? 'Todo al día' : 'Todavía no hay ninguna')}
        </small>
      </span>
    </Link>
  );
}
