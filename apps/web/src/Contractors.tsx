import {
  type Contractors as List,
  contractorsSchema,
  REQUIREMENTS,
  type Requirement,
  requirementName,
} from '@radarepp/schema';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { useData } from './api.js';
import { Banner } from './Banner.js';
import { ExpirationSign } from './expiration.js';
import { standing } from './standing.js';
import { Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

/** Short, for the heads of the table. */
const columnName: Record<Requirement, string> = {
  work_risk: 'Riesgos del trabajo',
  liability: 'Responsabilidad civil',
  ccss: 'Patrono CCSS',
  payroll: 'Planilla CCSS',
};

const people = (count: number) => `${count} ${count === 1 ? 'persona' : 'personas'}`;

export function Contractors() {
  const { data, error, reload } = useData(contractorsSchema, '/contractors');
  const ready = data?.contractors.filter(
    ({ requirements }) => standing(requirements, data.today) !== 'stop',
  ).length;
  return (
    <Shell wide>
      <Banner
        title="Contratistas"
        drawing="contractors"
        action={
          <Link className="pill small" to="/contratistas/nueva">
            Agregar
          </Link>
        }
      >
        {data &&
          (data.contractors.length > 0
            ? `${ready} de ${data.contractors.length} al día`
            : 'Todavía no hay ninguno')}
      </Banner>
      {!data ? (
        <Waiting error={error} onRetry={reload} />
      ) : data.contractors.length === 0 ? (
        <p className="part">
          Agregá al contratista, elegí qué documentos le pedís y mandale su enlace para que los
          suba.
        </p>
      ) : (
        <Table {...data} />
      )}
    </Shell>
  );
}

/** Like the people: a computer has a column for each document, and a phone says what is wrong. */
function Table({ contractors, today }: List) {
  const columns = REQUIREMENTS.filter((kind) =>
    contractors.some(({ requirements }) => requirements.some((one) => one.kind === kind)),
  );
  return (
    <div className="table">
      <ul style={{ '--columns': columns.length } as CSSProperties}>
        <li className="line heads" aria-hidden="true">
          <span />
          {columns.map((kind) => (
            <small key={kind}>{columnName[kind]}</small>
          ))}
          <span />
        </li>
        {contractors.map(({ id, name, workers, waiting, requirements }) => {
          const state = standing(requirements, today);
          const failing = requirements.filter((one) => one.state !== 'valid');
          return (
            <li key={id} className="line">
              <span className="grow">
                <Link className="cover" to={`/contratistas/${id}`}>
                  {name}
                </Link>
                <small>
                  {people(workers)}
                  {waiting > 0 && `, ${waiting} por revisar`}
                </small>
                {failing.map(({ kind, state }) => (
                  <small key={kind} className="bad phone-only">
                    {requirementName[kind]}: {state === 'missing' ? 'falta' : 'vencida'}
                  </small>
                ))}
              </span>
              {columns.map((kind) => {
                const found = requirements.find((one) => one.kind === kind);
                return (
                  <span key={kind} className="cell">
                    {found ? (
                      <ExpirationSign
                        expiresOn={found.expiresOn}
                        today={today}
                        size={30}
                        name={requirementName[kind]}
                        missing="Falta"
                      />
                    ) : (
                      <i aria-hidden="true">–</i>
                    )}
                  </span>
                );
              })}
              {state === 'stop' && (
                <Sign tone="stop" show="cross" size={36} label="Su gente no pasa" />
              )}
              {state === 'warn' && (
                <Sign tone="warn" show="exclamation" size={40} label="Documento por vencer" />
              )}
              {state === 'go' && <Sign tone="go" show="check" size={32} label="Al día" />}
              <b className={`summary ${{ stop: 'bad', warn: '', go: 'good' }[state]}`}>
                {{ stop: 'Su gente no pasa', warn: 'Documento por vencer', go: 'Al día' }[state]}
              </b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
