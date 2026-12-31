import {
  type Incident,
  type IncidentDetail,
  incidentDetailSchema,
  type IncidentEnd,
  type IncidentInput,
  incidentsSchema,
  type IncidentTold,
  isUntold,
  MAX_AFFECTED,
} from '@radarepp/schema';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { download, explainError, send, useData } from './api.js';
import { today as now, written } from './dates.js';
import { field, Form } from './Form.js';
import { ChoosePerson } from './Requests.js';
import { FormPage, Waiting } from './Shell.js';
import { Icon, Sign, type SignProps } from './signs.js';

const home = '/ajustes/incidentes';

function signOf(incident: Incident, today: string): Pick<SignProps, 'tone' | 'show'> {
  if (incident.end) return { tone: 'go', show: 'check' };
  if (!isUntold(incident)) return { tone: 'do', show: 'document' };
  return incident.dueOn < today
    ? { tone: 'stop', show: 'exclamation' }
    : { tone: 'warn', show: 'exclamation' };
}

function stateText(incident: Incident, today: string): string {
  const { end, dueOn, peopleTold, agencyTold } = incident;
  if (end) {
    const how = end.outcome === 'closed' ? 'Cerrado' : 'No afectó datos';
    return `${how}, ${written(end.on)}`;
  }
  if (!isUntold(incident)) return 'Falta escribir la revisión y cerrarlo';
  const missing = [!peopleTold && 'a las personas', !agencyTold && 'a la PRODHAB']
    .filter(Boolean)
    .join(' y ');
  return dueOn < today
    ? `Había que avisar ${missing} el ${written(dueOn)}`
    : `Avisá ${missing} a más tardar el ${written(dueOn)}`;
}

/** What happened to the data of the account, and what is left to do about it. */
export function Incidents() {
  const { data, error, reload } = useData(incidentsSchema, '/incidents');
  return (
    <section className="stack">
      <h2>Incidentes con los datos</h2>
      <p>
        Un incidente es cuando datos personales se pierden, se borran o los ve quien no debía: un
        celular robado, una contraseña que alguien más usó, un archivo mandado a otra persona.
      </p>
      <p>
        La ley da 5 días hábiles, desde el día en que ocurrió, para avisar a las personas afectadas
        y a la Agencia de Protección de Datos, PRODHAB.
      </p>
      <Link className="pill main" to={`${home}/nuevo`}>
        Registrar un incidente
      </Link>
      {data ? (
        <ul className="list">
          {data.incidents.map((incident) => (
            <li key={incident.id}>
              <Link className="line" to={`${home}/${incident.id}`}>
                <Sign {...signOf(incident, data.today)} size={40} />
                <span className="grow">
                  <b>Ocurrió el {written(incident.occurredOn)}</b>
                  <small>{stateText(incident, data.today)}</small>
                </span>
                <span className="next">
                  <Icon name="back" size={20} />
                </span>
              </Link>
            </li>
          ))}
          {data.incidents.length === 0 && <li className="line">No hay ninguno registrado.</li>}
        </ul>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </section>
  );
}

const whoWasAffected = ({ incident, people }: IncidentDetail) =>
  incident.everyone
    ? `Toda la lista: ${incident.affected} personas, también las que ya no vienen`
    : people.map(({ name }) => name).join(', ');

/** One incident, from what happened to what was learned. */
export function IncidentPage() {
  const { id = '' } = useParams();
  const { data, error, reload } = useData(incidentDetailSchema, `/incidents/${id}`);
  const [message, setMessage] = useState('');
  const [harmless, setHarmless] = useState(false);

  if (!data) {
    return (
      <FormPage back={home} title="Incidente">
        <Waiting error={error} onRetry={reload} />
      </FormPage>
    );
  }
  const { incident, today } = data;
  const { end, peopleTold, agencyTold } = incident;
  const untouched = !end && !peopleTold && !agencyTold;

  const act = async (step: string, body: unknown) => {
    try {
      await send(`/incidents/${id}/${step}`, body);
      await reload();
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };
  const take = async (what: 'notice' | 'people') => {
    setMessage('Preparando el archivo…');
    try {
      await download(`/incidents/${id}/${what}`);
      setMessage('');
    } catch (problem) {
      setMessage(explainError(problem));
    }
  };
  const tell = (who: IncidentTold['who'], action: string) => (
    <Form
      action={action}
      onSubmit={(form) =>
        act('told', { who, on: field(form, 'on'), how: field(form, 'how') } satisfies IncidentTold)
      }
    >
      <label>
        ¿Cómo se avisó?
        <input name="how" minLength={3} maxLength={500} autoComplete="off" required />
      </label>
      <label>
        Día en que se avisó
        <input
          type="date"
          name="on"
          defaultValue={today}
          min={incident.occurredOn}
          max={today}
          required
        />
      </label>
    </Form>
  );

  return (
    <FormPage back={home} title="Incidente" hint={`Ocurrió el ${written(incident.occurredOn)}`}>
      <div className="row due">
        <Sign {...signOf(incident, today)} size={44} />
        <span className="grow">
          <b>{stateText(incident, today)}</b>
          {isUntold(incident) && (
            <small>Son 5 días, de lunes a viernes. Los feriados no se descuentan.</small>
          )}
        </span>
      </div>

      <section className="part stack">
        <h2>Qué pasó</h2>
        <Telling {...incident} />
        <p>
          <b>A quién afectó:</b> {whoWasAffected(data) || 'A nadie de la lista'}
        </p>
        {incident.others && (
          <p>
            <b>Fuera de la lista:</b> {incident.others}
          </p>
        )}
        <p>
          Se supo el {written(incident.knownOn)}. Lo registró {incident.registeredBy}.
        </p>
        {untouched && (
          <Link className="link" to={`${home}/${id}/editar`}>
            Corregir o completar
          </Link>
        )}
      </section>

      {!end && (
        <section className="part stack">
          <h2>Para avisar</h2>
          <p>
            El aviso trae lo que pide la ley y no nombra a nadie: sirve para las personas y para la
            PRODHAB. La lista dice quién entra a su perfil.
          </p>
          <button className="pill gray" onClick={() => void take('notice')}>
            Descargar el aviso
          </button>
          <button className="pill gray" onClick={() => void take('people')}>
            Descargar la lista de personas
          </button>
        </section>
      )}
      <p role="status">{message}</p>

      <Told title="A las personas" told={peopleTold}>
        {!end && (
          <>
            <p>
              Al guardar, cada persona afectada lo ve en su perfil. A quien no entra a su perfil, ya
              no viene o no está en la lista, dale el aviso impreso o mandáselo. Después de guardar
              no se puede corregir lo que pasó.
            </p>
            {tell('people', 'Ya avisé a las personas')}
          </>
        )}
      </Told>
      <Told title="A la PRODHAB" told={agencyTold}>
        {!end && (
          <>
            <p>
              El aviso lo mandás vos, por el medio que indique la agencia. Guardá el comprobante.
            </p>
            {tell('agency', 'Ya avisé a la PRODHAB')}
          </>
        )}
      </Told>

      {end ? (
        <section className="part stack">
          <h2>La revisión</h2>
          <p>{end.review}</p>
          <p>
            {end.by}, {written(end.on)}
          </p>
        </section>
      ) : (
        ((untouched && harmless) || !isUntold(incident)) && (
          <section className="part stack">
            <h2>{untouched ? 'No afectó datos' : 'Revisar y cerrar'}</h2>
            <p>
              {untouched
                ? 'Si al revisar viste que nadie perdió ni vio datos, explicá por qué. Queda registrado y no hay que avisar.'
                : 'La ley pide revisar qué tan grande fue y qué se cambia para que no se repita.'}
            </p>
            <Form
              action={untouched ? 'Cerrar sin avisar' : 'Cerrar el incidente'}
              onSubmit={(form) =>
                act('end', {
                  outcome: untouched ? 'dismissed' : 'closed',
                  review: field(form, 'review'),
                } satisfies IncidentEnd)
              }
            >
              <label>
                {untouched ? 'Por qué no afectó datos' : 'Qué encontraste y qué se cambió'}
                <textarea name="review" rows={4} minLength={3} maxLength={2000} required />
              </label>
            </Form>
          </section>
        )
      )}
      {untouched && !harmless && (
        <section className="part">
          <button
            className="link"
            onClick={() => {
              setHarmless(true);
            }}
          >
            Al final no afectó datos
          </button>
        </section>
      )}
    </FormPage>
  );
}

type TellingProps = Pick<Incident, 'nature' | 'data' | 'actions' | 'contact'>;

/** What the law asks to tell. The affected person reads the same in the profile. */
export function Telling({ nature, data, actions, contact }: TellingProps) {
  return (
    <>
      <p>{nature}</p>
      <p>
        <b>Datos comprometidos:</b> {data}
      </p>
      <p>
        <b>Qué se hizo:</b> {actions}
      </p>
      <p>
        <b>Más información:</b> {contact}
      </p>
    </>
  );
}

interface ToldProps {
  title: string;
  told: Incident['peopleTold'];
  children: ReactNode;
}

function Told({ title, told, children }: ToldProps) {
  if (!told && !children) return null;
  return (
    <section className="part stack">
      <h2>{title}</h2>
      {told ? (
        <p>
          Avisado el {written(told.on)}. {told.how}. Lo anotó {told.by}.
        </p>
      ) : (
        children
      )}
    </section>
  );
}

/** A new one, or one that nobody has been told about yet. */
export function IncidentForm() {
  const { id } = useParams();
  return id ? <EditIncident id={id} /> : <IncidentFields />;
}

function EditIncident({ id }: { id: string }) {
  const { data, error, reload } = useData(incidentDetailSchema, `/incidents/${id}`);
  return data ? (
    <IncidentFields detail={data} />
  ) : (
    <FormPage back={`${home}/${id}`} title="Corregir el incidente">
      <Waiting error={error} onRetry={reload} />
    </FormPage>
  );
}

function IncidentFields({ detail }: { detail?: IncidentDetail }) {
  const old = detail?.incident;
  const navigate = useNavigate();
  const [id] = useState(() => old?.id ?? crypto.randomUUID());
  const [everyone, setEveryone] = useState(old?.everyone ?? true);
  const [people, setPeople] = useState(detail?.people ?? []);
  const [adding, setAdding] = useState(false);
  const [occurredOn, setOccurredOn] = useState(old?.occurredOn ?? '');
  const today = now();

  return (
    <FormPage
      back={old ? `${home}/${id}` : home}
      title={old ? 'Corregir el incidente' : 'Registrar un incidente'}
      hint="Primero detenelo: cambiá la contraseña, desconectá el celular o sacá a quien no debe entrar. Después registralo, aunque todavía no sepás todo."
    >
      <Form
        action="Guardar"
        onSubmit={async (form) => {
          const others = field(form, 'others');
          if (!everyone && people.length === 0 && !others) return 'Falta decir a quién afectó.';
          try {
            const input = {
              occurredOn,
              knownOn: field(form, 'knownOn'),
              nature: field(form, 'nature'),
              data: field(form, 'data'),
              actions: field(form, 'actions'),
              contact: field(form, 'contact'),
              everyone,
              people: everyone ? [] : people.map((person) => person.id),
              others,
            } satisfies IncidentInput;
            await send(`/incidents/${id}`, input, 'PUT');
            await navigate(`${home}/${id}`, { replace: true });
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <label>
          Día en que ocurrió
          <input
            type="date"
            value={occurredOn}
            max={today}
            aria-describedby="occurred-hint"
            required
            onChange={(event) => {
              setOccurredOn(event.target.value);
            }}
          />
        </label>
        <small id="occurred-hint">
          Los 5 días cuentan desde aquí. Si no estás seguro, poné el más temprano posible.
        </small>
        <label>
          Día en que se supo
          <input
            type="date"
            name="knownOn"
            defaultValue={old?.knownOn ?? today}
            min={occurredOn}
            max={today}
            required
          />
        </label>
        <label>
          Qué pasó, sin nombrar a nadie
          <textarea
            name="nature"
            rows={4}
            defaultValue={old?.nature}
            minLength={3}
            maxLength={2000}
            required
          />
        </label>
        <label>
          Qué datos quedaron comprometidos
          <textarea
            name="data"
            rows={3}
            defaultValue={old?.data}
            placeholder="Nombre, cédula, foto…"
            minLength={3}
            maxLength={2000}
            required
          />
        </label>
        <label>
          Qué se hizo de inmediato
          <textarea
            name="actions"
            rows={3}
            defaultValue={old?.actions}
            minLength={3}
            maxLength={2000}
            required
          />
        </label>
        <label>
          Dónde pueden pedir más información
          <input
            name="contact"
            defaultValue={old?.contact}
            placeholder="Un correo, un teléfono o una oficina"
            minLength={3}
            maxLength={200}
            autoComplete="off"
            required
          />
        </label>
        <fieldset className="reasons">
          <legend>¿A quién afectó?</legend>
          <label>
            <input
              type="radio"
              name="who"
              checked={everyone}
              onChange={() => {
                setEveryone(true);
              }}
            />
            A toda la lista
          </label>
          <label>
            <input
              type="radio"
              name="who"
              checked={!everyone}
              onChange={() => {
                setEveryone(false);
              }}
            />
            Solo a algunas personas
          </label>
        </fieldset>
        {!everyone && (
          <div className="stack">
            <ul className="list">
              {people.map((person) => (
                <li key={person.id} className="line">
                  <b className="grow">{person.name}</b>
                  <button
                    type="button"
                    className="link"
                    aria-label={`Quitar a ${person.name}`}
                    onClick={() => {
                      setPeople(people.filter((one) => one.id !== person.id));
                    }}
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ul>
            {adding ? (
              <ChoosePerson
                onChoose={({ id: chosen, name }) => {
                  if (chosen && !people.some((one) => one.id === chosen)) {
                    setPeople([...people, { id: chosen, name }]);
                  }
                  setAdding(false);
                }}
              />
            ) : (
              people.length < MAX_AFFECTED && (
                <button
                  type="button"
                  className="pill gray"
                  onClick={() => {
                    setAdding(true);
                  }}
                >
                  Agregar una persona
                </button>
              )
            )}
          </div>
        )}
        <label>
          Otras personas que no están en la lista (opcional)
          <textarea
            name="others"
            rows={2}
            defaultValue={old?.others}
            placeholder="Contactos de emergencia, gente de un contratista…"
            maxLength={2000}
          />
        </label>
      </Form>
    </FormPage>
  );
}
