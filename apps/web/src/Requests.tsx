import {
  type DataRequest,
  dataRequestsSchema,
  operator,
  reportPeopleSchema,
  type RequestAnswer,
  requestDetailSchema,
  type RequestInput,
  type RequestKind,
  requestName,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { download, explainError, send, useData, useSettled } from './api.js';
import { Banner } from './Banner.js';
import { today as now, written } from './dates.js';
import { field, Form } from './Form.js';
import { FormPage, Shell, Waiting } from './Shell.js';
import { Icon, Sign, type SignProps } from './signs.js';

function signOf({ state, dueOn }: DataRequest, today: string): Pick<SignProps, 'tone' | 'show'> {
  if (state === 'done') return { tone: 'go', show: 'check' };
  if (state === 'refused') return { tone: 'stop', show: 'cross' };
  if (state === 'open' && dueOn < today) return { tone: 'stop', show: 'exclamation' };
  return state === 'open' ? { tone: 'do', show: 'document' } : { tone: 'warn', show: 'message' };
}

function stateText({ state, dueOn, answeredOn }: DataRequest, today: string): string {
  const day = written(dueOn);
  switch (state) {
    case 'open':
      return dueOn < today ? `Había que responder el ${day}` : `Respondé a más tardar el ${day}`;
    case 'waiting':
      return `Esperando a la persona, que tiene hasta el ${day}`;
    case 'done':
      return `Atendida el ${written(answeredOn ?? today)}`;
    case 'refused':
      return `No se aceptó, ${written(answeredOn ?? today)}`;
  }
}

/** What people asked about their own data, and until when there is to answer. */
export function Requests() {
  const { data, error, reload } = useData(dataRequestsSchema, '/requests');
  const open = data?.requests.filter(({ state }) => state === 'open').length ?? 0;
  return (
    <Shell wide>
      <Banner
        title="Solicitudes"
        drawing="contractors"
        back="/personal"
        action={
          <Link className="pill small" to="/solicitudes/nueva">
            Registrar
          </Link>
        }
      >
        {data && (open > 0 ? `${open} por responder` : 'Nada por responder')}
      </Banner>
      {data ? (
        <section className="stack">
          <p className="muted">
            Cualquier persona puede pedir una copia de sus datos, corregirlos o que se borren. La
            ley da 5 días hábiles para responder.
          </p>
          <ul className="list">
            {data.requests.map((request) => (
              <li key={request.id}>
                <Link className="line" to={`/solicitudes/${request.id}`}>
                  <Sign {...signOf(request, data.today)} size={40} />
                  <span className="grow">
                    <b>{request.name}</b>
                    <small>{requestName[request.kind]}</small>
                    <small>{stateText(request, data.today)}</small>
                  </span>
                  <span className="next">
                    <Icon name="back" size={20} />
                  </span>
                </Link>
              </li>
            ))}
            {data.requests.length === 0 && (
              <li className="line">
                Todavía no hay. Cada quien la hace en su perfil, o la registrás vos si llega en
                papel.
              </li>
            )}
          </ul>
        </section>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}

/** One request, from what was asked to what was answered. */
export function RequestPage() {
  const { id = '' } = useParams();
  const { data, error, reload } = useData(requestDetailSchema, `/requests/${id}`);
  const [message, setMessage] = useState('');
  const [asking, setAsking] = useState(false);

  if (!data) {
    return (
      <FormPage back="/solicitudes" title="Solicitud de datos">
        <Waiting error={error} onRetry={reload} />
      </FormPage>
    );
  }
  const { request, today, active } = data;
  const { state, kind, personId } = request;
  const closed = state === 'done' || state === 'refused';

  const act = async (step: string, body: unknown) => {
    try {
      await send(`/requests/${id}/${step}`, body);
      await reload();
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };
  const take = async (what: 'copy' | 'receipt') => {
    setMessage('Preparando el archivo…');
    try {
      await download(`/requests/${id}/${what}`);
      setMessage('');
    } catch (problem) {
      setMessage(explainError(problem));
    }
  };

  return (
    <FormPage back="/solicitudes" title={request.name} hint={requestName[kind]}>
      <div className="row due">
        <Sign {...signOf(request, today)} size={44} />
        <span className="grow">
          <b>{stateText(request, today)}</b>
          {state === 'open' && (
            <small>Son 5 días, de lunes a viernes. Los feriados no se descuentan.</small>
          )}
        </span>
      </div>

      <section className="part stack">
        <h2>Qué pidió</h2>
        {request.detail && <p>{request.detail}</p>}
        <p>
          Recibida el {written(request.receivedOn)}
          {request.registeredBy ? `, la registró ${request.registeredBy}.` : ', desde su perfil.'}
        </p>
        {request.contact && <p>Avisarle en: {request.contact}</p>}
        {request.question && (
          <p>
            <b>Se le preguntó:</b> {request.question}
          </p>
        )}
        {request.reply && (
          <p>
            <b>Contestó:</b> {request.reply}
          </p>
        )}
        <div>
          <button className="pill gray small" onClick={() => void take('receipt')}>
            Descargar la constancia
          </button>
        </div>
      </section>

      {!closed && <Help kind={kind} personId={personId} active={active} />}
      {kind === 'copy' && personId && (
        <section className="part stack">
          <h2>La copia de sus datos</h2>
          <p>
            Trae todo lo guardado sobre la persona. Revisala antes de responder: una nota escrita a
            mano puede nombrar a alguien más.
          </p>
          <div>
            <button className="pill gray small" onClick={() => void take('copy')}>
              Descargar la copia
            </button>
          </div>
        </section>
      )}
      <p role="status">{message}</p>

      {state === 'waiting' && (
        <section className="part stack">
          <h2>Si ya te contestó</h2>
          <Form
            action="Guardar lo que contestó"
            onSubmit={(form) => act('reply', { text: field(form, 'text') })}
          >
            <label>
              Qué contestó
              <textarea name="text" rows={3} minLength={3} maxLength={1000} required />
            </label>
          </Form>
        </section>
      )}

      {closed ? (
        <section className="part stack">
          <h2>La respuesta</h2>
          <p>{request.answer}</p>
          <p>
            {request.answeredBy}, {written(request.answeredOn ?? today)}
          </p>
          {request.contact && <p>Falta que se la hagás llegar a {request.contact}.</p>}
        </section>
      ) : (
        <section className="part stack">
          <h2>Tu respuesta</h2>
          <Form
            action="Responder"
            onSubmit={(form) =>
              act('answer', {
                outcome: form.get('outcome') as RequestAnswer['outcome'],
                text: field(form, 'text'),
              } satisfies RequestAnswer)
            }
          >
            <fieldset className="reasons">
              <legend>¿Qué hiciste?</legend>
              <label>
                <input type="radio" name="outcome" value="done" required />
                Se hizo lo que pidió
              </label>
              <label>
                <input type="radio" name="outcome" value="refused" required />
                No se puede
              </label>
            </fieldset>
            <label>
              Explicáselo. Si no se puede, la ley pide escribir el motivo.
              <textarea name="text" rows={4} minLength={3} maxLength={1000} required />
            </label>
          </Form>
          {!request.question && !asking && (
            <button
              className="link"
              onClick={() => {
                setAsking(true);
              }}
            >
              Me falta información para responder
            </button>
          )}
        </section>
      )}

      {asking && !request.question && (
        <section className="part stack">
          <h2>Pedirle lo que falta</h2>
          <p>
            Se puede una sola vez. La persona tiene 5 días hábiles para contestar, y después
            empiezan otros 5 para vos.
          </p>
          <Form
            action="Preguntarle"
            onSubmit={(form) => act('question', { text: field(form, 'text') })}
          >
            <label>
              Qué te falta
              <textarea name="text" rows={3} minLength={3} maxLength={1000} required />
            </label>
          </Form>
        </section>
      )}
    </FormPage>
  );
}

interface HelpProps {
  kind: RequestKind;
  personId: string | null;
  active: boolean;
}

/** Where to do what was asked. */
function Help({ kind, personId, active }: HelpProps) {
  if (kind === 'copy') return null;
  const page = personId && active && (kind === 'correct' ? `${personId}/editar` : personId);
  return (
    <section className="part stack">
      <h2>{kind === 'correct' ? 'Cómo corregirlo' : 'Cómo borrarlo'}</h2>
      {kind === 'correct' ? (
        <p>Comprobá el dato con un documento antes de cambiarlo.</p>
      ) : (
        <p>
          Al sacar a la persona de la lista se borran su foto, su contacto de emergencia y su PIN.
          Sus entregas, cursos e ingresos todavía no se borran desde aquí: si hay que borrarlos,
          escribinos a {operator.email}.
        </p>
      )}
      {page && (
        <Link className="link" to={`/personal/${page}`}>
          {kind === 'correct' ? 'Corregir sus datos' : 'Abrir su página'}
        </Link>
      )}
    </section>
  );
}

interface Someone {
  /** Null for someone who is not on the list. */
  id: string | null;
  name: string;
}

/** For what comes on paper, by phone or in person. */
export function NewRequest() {
  const navigate = useNavigate();
  const { state } = useLocation() as { state: Someone | null };
  const [person, setPerson] = useState<Someone | null>(state);
  const [kind, setKind] = useState<RequestKind>('copy');
  const [id] = useState(() => crypto.randomUUID());
  const today = now();

  return (
    <FormPage
      back="/solicitudes"
      title="Registrar una solicitud"
      hint="Para lo que llega en papel, por teléfono o en persona. Los días cuentan desde que la recibiste."
    >
      {!person ? (
        <ChoosePerson
          onChoose={setPerson}
          onNobody={() => {
            setPerson({ id: null, name: '' });
          }}
        />
      ) : (
        <Form
          action="Registrar la solicitud"
          onSubmit={async (form) => {
            try {
              await send('/requests', {
                id,
                personId: person.id,
                name: person.id ? person.name : field(form, 'name'),
                kind,
                detail: field(form, 'detail'),
                contact: field(form, 'contact'),
                receivedOn: field(form, 'receivedOn'),
                identified: true,
              } satisfies RequestInput);
              await navigate(`/solicitudes/${id}`, { replace: true });
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          {person.id ? (
            <div className="row">
              <b className="grow">{person.name}</b>
              <button
                type="button"
                className="link"
                onClick={() => {
                  setPerson(null);
                }}
              >
                Cambiar
              </button>
            </div>
          ) : (
            <label>
              Nombre de la persona
              <input name="name" minLength={3} maxLength={120} autoComplete="off" required />
            </label>
          )}
          <KindChoice kind={kind} onChange={setKind} legend="¿Qué pide?" />
          <DetailInput kind={kind} />
          <label>
            ¿Dónde le respondés? Un correo, un teléfono o una dirección.
            <input name="contact" minLength={3} maxLength={200} autoComplete="off" required />
          </label>
          <label>
            Día en que la recibiste
            <input type="date" name="receivedOn" defaultValue={today} max={today} required />
          </label>
          <label className="accept">
            <input type="checkbox" required />
            <span>Vi su cédula, o la autorización de quien la representa.</span>
          </label>
        </Form>
      )}
    </FormPage>
  );
}

interface ChoosePersonProps {
  onChoose: (person: { id: string; name: string }) => void;
  /** For someone who is not on the list. Without it, only those of the list. */
  onNobody?: () => void;
}

export function ChoosePerson({ onChoose, onNobody }: ChoosePersonProps) {
  const [search, setSearch] = useState('');
  const wanted = useSettled(search.trim());
  const { data, error } = useData(
    reportPeopleSchema,
    `/reports/people?${new URLSearchParams({ search: wanted })}`,
  );
  return (
    <div>
      <label className="search">
        <Icon name="search" size={20} />
        <input
          type="search"
          aria-label="Buscar a la persona"
          placeholder="Nombre o cédula"
          autoComplete="off"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      </label>
      <ul className="list">
        {data?.people.map(({ id, name, position, active }) => (
          <li key={id} className="line">
            <span className="grow">
              <b>{name}</b>
              <small>{active ? position : `${position}. Ya no viene a la planta`}</small>
            </span>
            <button
              type="button"
              className="pill gray small"
              aria-label={`Elegir a ${name}`}
              onClick={() => {
                onChoose({ id, name });
              }}
            >
              Elegir
            </button>
          </li>
        ))}
        {wanted && data?.found === 0 && <li className="line">No hay nadie con ese dato.</li>}
        {error && <li className="line bad">{error}</li>}
      </ul>
      {onNobody && (
        <button className="link" onClick={onNobody}>
          No está en la lista
        </button>
      )}
    </div>
  );
}

interface KindChoiceProps {
  kind: RequestKind;
  onChange: (kind: RequestKind) => void;
  legend: string;
  names?: Record<RequestKind, string>;
}

export function KindChoice({ kind, onChange, legend, names = requestName }: KindChoiceProps) {
  return (
    <fieldset className="reasons">
      <legend>{legend}</legend>
      {(Object.keys(names) as RequestKind[]).map((one) => (
        <label key={one}>
          <input
            type="radio"
            name="kind"
            checked={kind === one}
            onChange={() => {
              onChange(one);
            }}
          />
          {names[one]}
        </label>
      ))}
    </fieldset>
  );
}

const details: Record<RequestKind, string> = {
  copy: 'Algo más que haya que saber (opcional)',
  correct: '¿Qué está mal, y cómo es lo correcto?',
  delete: '¿Qué hay que borrar, y por qué?',
};

export function DetailInput({ kind }: { kind: RequestKind }) {
  return (
    <label>
      {details[kind]}
      <textarea name="detail" rows={3} minLength={3} maxLength={1000} required={kind !== 'copy'} />
    </label>
  );
}
