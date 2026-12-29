import { catalogSchema, contractorsSchema, peopleSchema, permitsSchema } from '@casco/schema';
import { Link } from 'react-router';
import { useData } from './api.js';
import { overall } from './expiration.js';
import { PeopleList } from './PeopleList.js';
import { Shell, Waiting } from './Shell.js';
import { Sign, type Tone } from './signs.js';
import { isReady, standing } from './standing.js';
import { Worker } from './Worker.js';

/** How the plant is, and what waits for the manager. */
export function Today() {
  const { data, error, reload } = useData(peopleSchema, '/people');
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: permits } = useData(permitsSchema, '/permits');
  const { data: companies } = useData(contractorsSchema, '/contractors');

  if (!data || !catalog || !permits || !companies) {
    return (
      <Shell wide>
        <h1>Hoy</h1>
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }

  const { today, people } = data;
  const { contractors } = companies;
  const ready = people.filter((person) => isReady(person, permits.permits, today));
  const waiting = people.filter((person) => !ready.includes(person));
  const count = (state: ReturnType<typeof overall>) =>
    people.filter((person) => overall(person, today) === state).length;
  const unknown = count('unknown');
  const stopped = contractors.filter((one) => standing(one.requirements, today) === 'stop').length;

  return (
    <Shell wide>
      <div className="today">
        <section className="hero">
          <p>{writtenLong(today)}</p>
          {people.length > 0 ? (
            <h1>
              <strong>{ready.length}</strong> de {people.length} personas están al día
            </h1>
          ) : (
            <h1>Empezá por la lista de tu gente</h1>
          )}
          <Worker outfit={{ helmet: 'worn', vest: 'worn', gloves: 'worn', shoes: 'worn' }} />
          <Link className="pill" to={people.length > 0 ? '/entregar' : '/personal/carga'}>
            {people.length > 0 ? 'Entregar equipo' : 'Cargar desde Excel'}
          </Link>
        </section>
        {people.length > 0 && (
          <div className="tasks">
            <Task tone="stop" count={count('missing')} to="/personal?ver=missing">
              Les falta equipo
            </Task>
            <Task
              tone="do"
              count={contractors.reduce((sum, one) => sum + one.waiting, 0)}
              to="/contratistas"
            >
              Por revisar de contratistas
            </Task>
            <Task tone="warn" count={count('soon')} to="/personal?ver=soon">
              Con equipo por vencer
            </Task>
            {stopped > 0 && (
              <Task tone="stop" count={stopped} to="/contratistas">
                Contratistas sin documentos al día
              </Task>
            )}
            {unknown > 0 && (
              <Task tone="warn" count={unknown} to="/ajustes">
                Con un puesto sin equipo elegido
              </Task>
            )}
          </div>
        )}
        {waiting.length > 0 && (
          <section className="stack">
            <div className="row spread">
              <h2>Pendientes</h2>
              <Link className="link" to="/personal">
                Ver a todos
              </Link>
            </div>
            <PeopleList
              people={waiting.slice(0, 6)}
              today={today}
              catalog={catalog}
              permits={permits.permits}
            />
          </section>
        )}
      </div>
    </Shell>
  );
}

const writtenLong = (day: string) => {
  const text = new Intl.DateTimeFormat('es-CR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(Date.parse(day));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

interface TaskProps {
  tone: Tone;
  count: number;
  to: string;
  children: string;
}

const shown = { stop: 'cross', do: 'document', warn: 'exclamation', go: 'check' } as const;

/** With nothing left to do, it turns into a green check. */
function Task({ tone, count, to, children }: TaskProps) {
  const now = count > 0 ? tone : 'go';
  return (
    <Link className="card task" to={to}>
      <Sign tone={now} show={shown[now]} size={48} />
      <span>{children}</span>
      <b>{count}</b>
    </Link>
  );
}
