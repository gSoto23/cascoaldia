import {
  type BadgeOwner,
  badgeOwnerSchema,
  type Catalog,
  catalogSchema,
  expiration,
  isMissing,
  type Person,
  type PersonDetail,
  personDetailSchema,
  rosterSchema,
  sizeKindOf,
} from '@radarepp/schema';
import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useWarehouse } from './Account.js';
import { explainError, send, useData, useSettled } from './api.js';
import { whenExpires } from './dates.js';
import { ExpirationText, withNames } from './expiration.js';
import { rosterPath, Search } from './filters.js';
import { Camera, useReader } from './gate/Scanner.js';
import { Pager } from './Pager.js';
import { Photo } from './Photo.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Icon, Screen, Sign } from './signs.js';
import { Signature } from './Signature.js';

type Named = ReturnType<typeof withNames>[number];
const expiresSoon = (item: Named, today: string) => expiration(item.expiresOn, today) === 'soon';

/** What a badge holds. A person who types fast in the search is not a reader. */
const BADGE = /^[\w-]{22}$/;

/** First the people who are missing something, and then those who are about to. */
export function ChoosePerson() {
  const warehouse = useWarehouse();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [scanning, setScanning] = useState(false);
  const [page, setPage] = useState(1);
  const [scanned, setScanned] = useState<BadgeOwner['owner'] | 'unknown'>();
  const [message, setMessage] = useState('');
  const { data, error, reload } = useData(
    rosterSchema,
    rosterPath({ view: 'deliver', search: useSettled(search.trim()), page }),
  );
  const { data: catalog } = useData(catalogSchema, '/catalog');

  async function find(code: string) {
    write('');
    setMessage('');
    try {
      const answer = await send('/people/badge', { code });
      const { owner } = badgeOwnerSchema.parse(await answer.json());
      if (owner?.kind === 'plant') await navigate(`/entregar/${owner.id}`);
      else setScanned(owner ?? 'unknown');
    } catch (problem) {
      setMessage(explainError(problem));
    }
  }
  useReader((code) => {
    if (BADGE.test(code)) void find(code);
  });
  function write(text: string) {
    setSearch(text);
    setPage(1);
  }

  if (!data || !catalog) {
    return (
      <Shell>
        <h1>¿A quién le entregás?</h1>
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }

  const { today, people, found } = data;
  const missing = (person: Person) =>
    withNames(person, catalog).filter((item) => isMissing(item, today));
  const soon = (person: Person) =>
    withNames(person, catalog).filter((item) => expiresSoon(item, today));
  const detail = (person: Person) => {
    if (person.equipment.length === 0) return 'Su puesto no tiene equipo elegido';
    const lacking = missing(person);
    if (lacking.length > 0) return lacking.map((item) => item.name).join(', ');
    return (
      soon(person)
        .map((item) => `${item.name}: vence ${whenExpires(item.expiresOn ?? today, today)}`)
        .join(', ') || 'Equipo al día'
    );
  };
  const lines = (group: Person[]) => (
    <ul className="list">
      {group.map((person) => (
        <li key={person.id}>
          <Link className="line" to={`/entregar/${person.id}`}>
            <Photo person={person} size={46} />
            <span className="grow">
              <b>{person.name}</b>
              <small>{detail(person)}</small>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
  const pending = people.filter((person) => missing(person).length > 0);
  const rest = people.filter((person) => !pending.includes(person));
  const expiring = rest.filter((person) => soon(person).length > 0);
  const others = rest.filter((person) => !expiring.includes(person));

  return (
    <Shell>
      <h1>¿A quién le entregás?</h1>
      {scanning && <Camera onCode={(code) => void find(code)} />}
      <button
        className={`pill ${scanning ? 'gray' : 'main'}`}
        onClick={() => {
          setScanning(!scanning);
          setScanned(undefined);
        }}
      >
        {scanning ? 'Cerrar la cámara' : 'Escanear el carné'}
      </button>
      <div role="status">
        {scanned === 'unknown' && (
          <p className="row">
            <Sign tone="warn" show="exclamation" size={40} />
            Ese carné no es de nadie de la lista. Puede estar anulado.
          </p>
        )}
        {scanned && scanned !== 'unknown' && (
          <p className="row">
            <Sign tone="do" show="document" size={40} />
            <span>
              {scanned.name} es contratista y trae su equipo.{' '}
              {!warehouse && (
                <Link className="link" to={`/personal/${scanned.id}/revisar`}>
                  Revisar su equipo
                </Link>
              )}
            </span>
          </p>
        )}
      </div>
      <p className="error" role="alert">
        {message}
      </p>
      <Search value={search} onChange={write} />
      {found === 0 && search && <p>No hay nadie con ese dato.</p>}
      {pending.length > 0 && lines(pending)}
      {pending.length === 0 && !search && data.page === 1 && (
        <p className="part row">
          <Sign tone="go" show="check" size={44} />
          Nadie tiene equipo pendiente.
        </p>
      )}
      {expiring.length > 0 && (
        <>
          <h2>Por vencer</h2>
          {lines(expiring)}
        </>
      )}
      {others.length > 0 && (
        <>
          <h2>Todos los demás</h2>
          {lines(others)}
        </>
      )}
      <Pager page={data.page} found={found} onChange={setPage} />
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
  const warehouse = useWarehouse();
  const needed = withNames(person, catalog);
  // What the person asked to replace, when the manager comes from there.
  const [params] = useSearchParams();
  // The same id every time it is sent, so a lost answer never saves it twice.
  const [deliveryId, setDeliveryId] = useState(() => crypto.randomUUID());
  const [chosen, setChosen] = useState(() => {
    const due = needed.filter((item) => isMissing(item, today) || item.id === params.get('equipo'));
    // What is about to expire is marked only when it is all there is: the signature says it was
    // received.
    const marked = due.length > 0 ? due : needed.filter((item) => expiresSoon(item, today));
    return new Set(marked.map((item) => item.id));
  });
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
          <Leave />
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
        {!warehouse && (
          <Link className="pill white" to={`/personal/${person.id}`}>
            Ver el expediente
          </Link>
        )}
      </Screen>
    );
  }

  const item = items[step];
  if (!item) return null;
  const next = items[step + 1];
  const kind = sizeKindOf(item);
  const size = kind && person.sizes[kind];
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
        {size && <span className="tag">Talla {size}</span>}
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

/** To the screen this one was opened from: the list, the record or Hoy. */
function Leave() {
  const navigate = useNavigate();
  const { key } = useLocation();
  return (
    <Link
      className="round"
      to="/entregar"
      aria-label="Volver"
      onClick={(event) => {
        // The first screen of the tab has nowhere to go back to.
        if (key === 'default') return;
        event.preventDefault();
        void navigate(-1);
      }}
    >
      <Icon name="back" />
    </Link>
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
