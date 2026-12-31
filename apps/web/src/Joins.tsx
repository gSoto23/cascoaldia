import {
  catalogSchema,
  createdSchema,
  type Joins as Data,
  joinsSchema,
  writtenIdNumber,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link } from 'react-router';
import { download, explainError, send, useData, useRepeated } from './api.js';
import { Banner } from './Banner.js';
import { Confirm } from './Confirm.js';
import { field, Form } from './Form.js';
import { Shell, Waiting } from './Shell.js';

/** They are in front of the manager, waiting: the list shows them as they ask. */
const EVERY = 10_000;

/** Who asked for a profile from the poster. */
export function Joins() {
  const { data, error, reload } = useData(joinsSchema, '/joins');
  const { data: catalog, error: catalogError } = useData(catalogSchema, '/catalog');
  const [message, setMessage] = useState('');
  const [approved, setApproved] = useState<{ id: string; name: string }>();
  useRepeated(reload, EVERY);

  const poster = async () => {
    setMessage('Preparando el archivo…');
    try {
      await download('/reports/poster');
      setMessage('');
    } catch (problem) {
      setMessage(explainError(problem));
    }
  };

  return (
    <Shell wide>
      <Banner title="Por unirse" drawing="people" back="/personal">
        {data && (data.joins.length > 0 ? `${data.joins.length} por aprobar` : 'Nadie por aprobar')}
      </Banner>
      {data && catalog ? (
        <section className="stack">
          <p className="muted">
            Escanearon el afiche y pidieron su acceso. Pedile a cada quien el código que ve en su
            celular: si es el mismo, aprobalo.
          </p>
          <div role="status" className="join-done">
            {approved && (
              <p>
                <b>{approved.name}</b> ya puede crear su PIN en su celular.{' '}
                <Link to={`/personal/${approved.id}`}>Ver su expediente</Link>
              </p>
            )}
          </div>
          <ul className="list">
            {data.joins.map((join) => (
              <li key={join.id} className="join">
                <Row
                  join={join}
                  positions={catalog.positions}
                  onApproved={async (id) => {
                    setApproved({ id, name: join.person?.name ?? join.name });
                    window.scrollTo(0, 0);
                    await reload();
                  }}
                  onRefused={reload}
                />
              </li>
            ))}
            {data.joins.length === 0 && (
              <li className="line">
                Pegá el afiche en la planta. Cuando alguien lo escanee y pida su acceso, sale aquí.
              </li>
            )}
          </ul>
          <div>
            <button className="pill gray small" onClick={() => void poster()}>
              Descargar el afiche
            </button>
          </div>
          <p role="status">{message}</p>
        </section>
      ) : (
        <Waiting error={error ?? catalogError} onRetry={reload} />
      )}
    </Shell>
  );
}

interface RowProps {
  join: Data['joins'][number];
  positions: { id: string; name: string }[];
  onApproved: (id: string) => Promise<void>;
  onRefused: () => Promise<void>;
}

function Row({ join, positions, onApproved, onRefused }: RowProps) {
  const { id, name, idNumber, code, person } = join;
  const [refusing, setRefusing] = useState(false);
  const [message, setMessage] = useState('');

  return (
    <article className="stack" aria-label={name}>
      <div className="row">
        <span className="grow">
          <b>{name}</b>
          <small>{writtenIdNumber(idNumber)}</small>
        </span>
        <span className="join-number">
          <small>Código</small>
          <b>{code}</b>
        </span>
      </div>
      {person ? (
        <p>
          Esa cédula ya está en tu lista: {person.name}, {person.position}.
          {person.hasPin &&
            ' Ya tiene PIN. Si lo aprobás, crea uno nuevo y el anterior deja de servir.'}
        </p>
      ) : (
        <p>
          No está en tu lista. Al aprobarlo se agrega. Si es de un contratista, agregalo primero en{' '}
          <Link to="/contratistas">Contratistas</Link>.
        </p>
      )}
      {!person && positions.length === 0 ? (
        <Link className="link" to="/ajustes/puestos/nuevo">
          Primero creá un puesto
        </Link>
      ) : (
        <Form
          action="Aprobar"
          onSubmit={async (form) => {
            try {
              const positionId = person ? null : field(form, 'positionId');
              const response = await send(`/joins/${id}/approval`, { positionId });
              await onApproved(createdSchema.parse(await response.json()).id);
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          {!person && (
            <label>
              Puesto
              <select name="positionId" defaultValue="" required>
                <option value="" disabled>
                  Elegí uno
                </option>
                {positions.map((position) => (
                  <option key={position.id} value={position.id}>
                    {position.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </Form>
      )}
      {refusing ? (
        <Confirm
          question={`¿No aprobás a ${name}? En su celular va a ver que hable con vos.`}
          action="No aprobar"
          onConfirm={async () => {
            try {
              await send(`/joins/${id}`, undefined, 'DELETE');
              await onRefused();
            } catch (problem) {
              setRefusing(false);
              setMessage(explainError(problem));
            }
          }}
          onCancel={() => {
            setRefusing(false);
          }}
        />
      ) : (
        <button
          className="link"
          onClick={() => {
            setRefusing(true);
          }}
        >
          No aprobar
        </button>
      )}
      <p role="status">{message}</p>
    </article>
  );
}
