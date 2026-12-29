import { catalogSchema, type Delivery, permitsSchema, personDetailSchema } from '@casco/schema';
import { type ChangeEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { QrCode } from './Badge.js';
import { Confirm } from './Confirm.js';
import { problemText, stoppedBy } from './standing.js';
import { written } from './dates.js';
import { ExpirationSign, ExpirationText, overall, withNames } from './expiration.js';
import { field, Form } from './Form.js';
import { Photo, shrinkPhoto } from './Photo.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

export function PersonPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useData(personDetailSchema, `/people/${id}`);
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: allPermits, error: permitsError } = useData(permitsSchema, '/permits');
  const [message, setMessage] = useState('');
  const [asking, setAsking] = useState<'badge' | 'leave'>();

  if (!data || !catalog || !allPermits) {
    return (
      <Shell>
        <Back to="/personal" />
        <Waiting error={error ?? permitsError} onRetry={reload} />
      </Shell>
    );
  }

  const { person, today, deliveries } = data;
  const state = overall(person, today);
  const contractor = person.kind === 'contractor';
  const missing = contractor ? 'Sin revisar' : 'Sin entregar';
  const permits = allPermits.permits.filter((permit) => permit.personId === id);
  const stopped = stoppedBy(person, permits);

  /** Runs it, shows what went wrong, and brings the fresh data. */
  async function run(work: () => Promise<unknown>) {
    setMessage('');
    try {
      await work();
      await reload();
    } catch (problem) {
      setMessage(explainError(problem));
    }
  }

  function changePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('Guardando la foto…');
    shrinkPhoto(file).then(
      (photo) => run(() => send(`/people/${id}/photo`, photo, 'PUT')),
      () => {
        setMessage('No se pudo abrir esa foto. Probá con otra.');
      },
    );
  }

  return (
    <Shell>
      <Back to="/personal" />
      <header className="person">
        <Photo person={person} size={132} full eager />
        <label className="pill white small upload">
          {person.photoId ? 'Cambiar la foto' : 'Agregar la foto'}
          <input type="file" accept="image/*" onChange={changePhoto} />
        </label>
        {!person.photoId && (
          <p className="muted">De frente, con buena luz, sin casco ni lentes oscuros.</p>
        )}
        <p role="status">{message}</p>
        <h1>{person.name}</h1>
        <p className="muted">
          {contractor
            ? `${person.position.name}, contratista`
            : `${person.position.name}, talla ${person.size ?? ''}, n.º ${person.employeeNumber ?? ''}`}
        </p>
        {stopped && (
          <span className="state missing">
            <Sign tone="stop" show="cross" size={30} /> {stopped}
          </span>
        )}
        {state === 'missing' && (
          <span className="state missing">
            <Sign tone="stop" show="cross" size={30} /> Le falta equipo
          </span>
        )}
        {(state === 'soon' || state === 'good') && (
          <span className="state">
            <Sign tone="go" show="check" size={28} /> Equipo al día
          </span>
        )}
      </header>

      {contractor && (
        <section className="card stack">
          <h2>Autorización</h2>
          {permits.map((permit) => (
            <div key={permit.contractor.id}>
              <Link className="link" to={`/contratistas/${permit.contractor.id}`}>
                {permit.contractor.name}
              </Link>
              <small>
                Hasta el {written(permit.endsOn)}. {permit.areas}
              </small>
              {permit.problems.map((problem) => (
                <small key={problem} className="bad">
                  {problemText[problem]}
                </small>
              ))}
            </div>
          ))}
          {permits.length === 0 && <p>Ninguna empresa contratista tiene a esta persona.</p>}
        </section>
      )}

      <section className="card needs-grid" aria-label="Equipo del puesto">
        {withNames(person, catalog).map((item) => (
          <div key={item.id}>
            <span className="stacked">
              <Sign tone="do" show={item.picture} size={68} />
              <ExpirationSign
                expiresOn={item.expiresOn}
                today={today}
                size={34}
                missing={missing}
              />
            </span>
            <b>{item.name}</b>
            <ExpirationText expiresOn={item.expiresOn} today={today} missing={missing} />
          </div>
        ))}
        {state === 'unknown' && (
          <div>
            <Sign tone="warn" show="exclamation" size={56} />
            <p>Todavía no se eligió qué equipo necesita su puesto.</p>
            <Link className="link" to={`/ajustes/puestos/${person.position.id}`}>
              Elegir el equipo
            </Link>
          </div>
        )}
      </section>
      {person.equipment.length > 0 && (
        <Link className="pill blue" to={contractor ? `/personal/${id}/revisar` : `/entregar/${id}`}>
          {contractor ? 'Revisar su equipo' : 'Entregar equipo'}
        </Link>
      )}

      <section className="card row">
        <QrCode code={person.badgeCode} />
        <span className="grow">
          <b>Carné</b>
          <Link className="link" to={`/personal/${id}/carne`}>
            Ver o imprimir
          </Link>
          <button
            className="link"
            onClick={() => {
              setAsking('badge');
            }}
          >
            Se perdió: hacer otro
          </button>
        </span>
      </section>
      {asking === 'badge' && (
        <Confirm
          question="El carné anterior deja de servir y hay que imprimir el nuevo."
          action="Hacer otro carné"
          onCancel={() => {
            setAsking(undefined);
          }}
          onConfirm={async () => {
            setAsking(undefined);
            await run(() => send(`/people/${id}/badge`, {}));
          }}
        />
      )}

      {deliveries.length > 0 && (
        <section className="card stack">
          <h2>{contractor ? 'Equipo revisado' : 'Entregas firmadas'}</h2>
          {deliveries.map((delivery) => (
            <SignedDelivery
              key={delivery.id}
              delivery={delivery}
              name={person.name}
              onChange={reload}
            />
          ))}
        </section>
      )}

      <div className="links">
        <Link to={`/personal/${id}/editar`}>Editar los datos</Link>
        <button
          className="link"
          onClick={() => {
            setAsking('leave');
          }}
        >
          {contractor ? 'Ya no viene' : 'Ya no trabaja aquí'}
        </button>
      </div>
      {asking === 'leave' && (
        <Confirm
          question={`${person.name} sale de la lista, el carné deja de servir y la foto se borra. Su historial se conserva.`}
          action="Sacar de la lista"
          onCancel={() => {
            setAsking(undefined);
          }}
          onConfirm={async () => {
            try {
              await send(`/people/${id}/leave`, {});
              await navigate('/personal');
            } catch (problem) {
              setAsking(undefined);
              setMessage(explainError(problem));
            }
          }}
        />
      )}
    </Shell>
  );
}

interface SignedProps {
  delivery: Delivery;
  name: string;
  onChange: () => Promise<void>;
}

function SignedDelivery({ delivery, name, onChange }: SignedProps) {
  const [correcting, setCorrecting] = useState(false);
  const { id, correction } = delivery;

  return (
    <article className="delivery">
      <div className="row">
        <span className={`grow ${correction ? 'struck' : ''}`}>
          <b>{delivery.items.map((item) => item.name).join(', ')}</b>
          <small>
            {written(delivery.deliveredOn)}, {delivery.kind === 'checked' ? 'revisó' : 'entregó'}{' '}
            {delivery.deliveredBy}
          </small>
        </span>
        {delivery.kind === 'delivered' && (
          <img src={`/api/deliveries/${id}/signature`} alt={`Firma de ${name}`} loading="lazy" />
        )}
      </div>
      {correction ? (
        <small className="bad">
          No cuenta: {correction.reason} ({correction.correctedBy})
        </small>
      ) : correcting ? (
        <Form
          action="Guardar la corrección"
          onSubmit={async (data) => {
            try {
              await send(`/deliveries/${id}/correction`, { reason: field(data, 'reason') });
              await onChange();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            ¿Qué pasó? Se conserva, pero deja de contar.
            <input name="reason" minLength={3} maxLength={300} required autoFocus />
          </label>
        </Form>
      ) : (
        <button
          className="link"
          onClick={() => {
            setCorrecting(true);
          }}
        >
          Fue un error
        </button>
      )}
    </article>
  );
}
