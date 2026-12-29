import { contractorsSchema } from '@casco/schema';
import { Link } from 'react-router';
import { useData } from './api.js';
import { requirementName, standing } from './standing.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

const people = (count: number) => `${count} ${count === 1 ? 'persona' : 'personas'}`;

export function Contractors() {
  const { data, error, reload } = useData(contractorsSchema, '/contractors');
  return (
    <Shell>
      <Back to="/personal" />
      <div className="row spread">
        <h1>Contratistas</h1>
        <Link className="pill blue small" to="/contratistas/nueva">
          Agregar
        </Link>
      </div>
      {!data ? (
        <Waiting error={error} onRetry={reload} />
      ) : data.contractors.length === 0 ? (
        <p className="card">
          Agregá la empresa, elegí qué documentos le pedís y mandale su enlace para que los suba.
        </p>
      ) : (
        <ul className="card list">
          {data.contractors.map((contractor) => {
            const state = standing(contractor.requirements, data.today);
            const failing = contractor.requirements.filter((one) => one.state !== 'valid');
            return (
              <li key={contractor.id}>
                <Link className="line" to={`/contratistas/${contractor.id}`}>
                  <span className="grow">
                    <b>{contractor.name}</b>
                    <small>
                      {people(contractor.workers)}
                      {contractor.waiting > 0 && `, ${contractor.waiting} por revisar`}
                    </small>
                    {failing.map(({ kind, state }) => (
                      <small key={kind} className="bad">
                        {requirementName[kind]}: {state === 'missing' ? 'falta' : 'vencida'}
                      </small>
                    ))}
                  </span>
                  {state === 'stop' && (
                    <Sign tone="stop" show="cross" size={40} label="Su gente no pasa" />
                  )}
                  {state === 'warn' && (
                    <Sign tone="warn" show="exclamation" size={42} label="Documento por vencer" />
                  )}
                  {state === 'go' && <Sign tone="go" show="check" size={36} label="Al día" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}
