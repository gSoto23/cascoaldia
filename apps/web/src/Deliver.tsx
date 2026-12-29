import {
  type Catalog,
  catalogSchema,
  peopleSchema,
  type Person,
  type PersonDetail,
  personDetailSchema,
} from '@radarepp/schema';
import { useCallback, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { ExpirationText, isMissing, withNames } from './expiration.js';
import { Photo } from './Photo.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Icon, Screen, Sign } from './signs.js';
import { Signature } from './Signature.js';

/** First the people who are missing something. */
export function ChoosePerson() {
  const { data, error, reload } = useData(peopleSchema, '/people');
  const { data: catalog } = useData(catalogSchema, '/catalog');

  if (!data || !catalog) {
    return (
      <Shell>
        <h1>¿A quién le entregás?</h1>
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }

  const { today } = data;
  // Contractors bring their own.
  const people = data.people.filter((person) => person.kind === 'plant');
  const missing = (person: Person) =>
    withNames(person, catalog).filter((item) => isMissing(item, today));
  const lines = (group: Person[]) => (
    <ul className="list">
      {group.map((person) => (
        <li key={person.id}>
          <Link className="line" to={`/entregar/${person.id}`}>
            <Photo person={person} size={46} />
            <span className="grow">
              <b>{person.name}</b>
              <small>
                {person.equipment.length === 0
                  ? 'Su puesto no tiene equipo elegido'
                  : missing(person)
                      .map((item) => item.name)
                      .join(', ') || 'Equipo al día'}
              </small>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
  const pending = people.filter((person) => missing(person).length > 0);
  const others = people.filter((person) => missing(person).length === 0);

  return (
    <Shell>
      <h1>¿A quién le entregás?</h1>
      {pending.length > 0 ? (
        lines(pending)
      ) : (
        <p className="part row">
          <Sign tone="go" show="check" size={44} />
          Nadie tiene equipo pendiente.
        </p>
      )}
      {others.length > 0 && (
        <>
          <h2>Todos los demás</h2>
          {lines(others)}
        </>
      )}
    </Shell>
  );
}

export function Deliver() {
  const { id = '' } = useParams();
  const { data, error, reload } = useData(personDetailSchema, `/people/${id}`);
  const { data: catalog } = useData(catalogSchema, '/catalog');
  if (!data || !catalog) {
    return (
      <Shell>
        <Back to="/entregar" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  return <Steps detail={data} catalog={catalog} />;
}

/** Choose, explain each thing, and sign on the last one. */
function Steps({ detail: { person, today }, catalog }: { detail: PersonDetail; catalog: Catalog }) {
  const needed = withNames(person, catalog);
  // What the person asked to replace, when the manager comes from there.
  const [params] = useSearchParams();
  // The same id every time it is sent, so a lost answer never saves it twice.
  const [deliveryId, setDeliveryId] = useState(() => crypto.randomUUID());
  const [chosen, setChosen] = useState(
    () =>
      new Set(
        needed
          .filter((item) => isMissing(item, today) || item.id === params.get('equipo'))
          .map((item) => item.id),
      ),
  );
  const [step, setStep] = useState<number | 'choose' | 'done'>('choose');
  const [signature, setSignature] = useState<string>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const items = needed.filter((item) => chosen.has(item.id));

  // Always the same function: the signature space starts over when it changes.
  const sign = useCallback((drawing: string | undefined) => {
    setSignature(drawing);
    setMessage('');
  }, []);

  async function save() {
    if (!signature) {
      setMessage('Falta la firma.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await send('/deliveries', {
        id: deliveryId,
        personId: person.id,
        equipmentIds: items.map((item) => item.id),
        signature,
      });
      setStep('done');
    } catch (problem) {
      setMessage(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  if (step === 'choose') {
    return (
      <Shell>
        <div className="row">
          <Back to="/entregar" />
          <Who person={person} />
        </div>
        <h1>¿Qué se le entrega?</h1>
        <ul className="list">
          {needed.map((item) => (
            <li key={item.id}>
              <label className="line">
                <Sign tone="do" show={item.picture} size={46} />
                <span className="grow">
                  <b>{item.name}</b>
                  <ExpirationText expiresOn={item.expiresOn} today={today} />
                </span>
                <input
                  type="checkbox"
                  checked={chosen.has(item.id)}
                  onChange={(event) => {
                    const next = new Set(chosen);
                    if (event.target.checked) next.add(item.id);
                    else next.delete(item.id);
                    setChosen(next);
                    // Other things make another delivery.
                    setDeliveryId(crypto.randomUUID());
                  }}
                />
              </label>
            </li>
          ))}
          {needed.length === 0 && <li className="line">Su puesto no tiene equipo elegido.</li>}
        </ul>
        <button
          className="pill main"
          disabled={items.length === 0}
          onClick={() => {
            setStep(0);
          }}
        >
          Empezar
        </button>
      </Shell>
    );
  }

  if (step === 'done') {
    const pending = needed.filter((item) => !chosen.has(item.id) && isMissing(item, today));
    return (
      <Screen scene="check">
        <h1>Entregado</h1>
        <p>
          {items.map((item) => item.name).join(', ')} para {person.name}. La firma quedó en su
          expediente.
        </p>
        {pending.length > 0 && (
          <p className="row">
            <Sign tone="stop" show="cross" size={40} />
            Todavía le falta: {pending.map((item) => item.name.toLowerCase()).join(', ')}.
          </p>
        )}
        <Link className="pill" to="/entregar">
          Entregar a otra persona
        </Link>
        <Link className="pill white" to={`/personal/${person.id}`}>
          Ver el expediente
        </Link>
      </Screen>
    );
  }

  const item = items[step];
  if (!item) return null;
  const next = items[step + 1];
  return (
    <Screen
      scene={item.picture}
      short={!next}
      top={
        <>
          <button
            className="round"
            aria-label="Volver"
            onClick={() => {
              // The signature space closes with the step, and its drawing with it.
              setSignature(undefined);
              setMessage('');
              setStep(step === 0 ? 'choose' : step - 1);
            }}
          >
            <Icon name="back" />
          </button>
          <Who person={person} />
        </>
      }
    >
      {items.length > 1 && (
        <div className="steps" role="img" aria-label={`Equipo ${step + 1} de ${items.length}`}>
          {items.map((one, index) => (
            <i key={one.id} className={index <= step ? 'on' : ''} />
          ))}
        </div>
      )}
      <div className="row spread">
        <h1>{item.name}</h1>
        {person.size && <span className="tag">Talla {person.size}</span>}
      </div>
      {item.doTip && (
        <p className="row tip">
          <Sign tone="go" show="check" size={38} label="Sí" />
          {item.doTip}
        </p>
      )}
      {item.dontTip && (
        <p className="row tip">
          <Sign tone="stop" show="cross" size={40} label="No" />
          {item.dontTip}
        </p>
      )}
      {next ? (
        <button
          className="pill main"
          onClick={() => {
            setStep(step + 1);
          }}
        >
          Entendido, sigue {next.name.toLowerCase()}
        </button>
      ) : (
        <>
          <p>Recibe: {items.map((one) => one.name.toLowerCase()).join(', ')}.</p>
          <Signature name={person.name} onChange={sign} />
          <p className="error" role="alert">
            {message}
          </p>
          <button className="pill main" disabled={busy} onClick={() => void save()}>
            Guardar entrega
          </button>
        </>
      )}
    </Screen>
  );
}

function Who({ person }: { person: Person }) {
  return (
    <span className="who">
      <Photo person={person} size={40} />
      {person.name}
    </span>
  );
}
