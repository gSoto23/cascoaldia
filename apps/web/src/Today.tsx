import {
  catalogSchema,
  contractorsSchema,
  coursesSchema,
  peopleSchema,
  permitsSchema,
} from '@casco/schema';
import { Link } from 'react-router';
import { useData } from './api.js';
import { expiresSoon, overall } from './expiration.js';
import { PeopleList } from './PeopleList.js';
import { Shell, Waiting } from './Shell.js';
import { Sign, type Tone } from './signs.js';
import { isReady, needsInduction, standing } from './standing.js';
import { Worker } from './Worker.js';

/** How the plant is, and what waits for the manager. */
export function Today() {
  const { data, error, reload } = useData(peopleSchema, '/people');
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: permits } = useData(permitsSchema, '/permits');
  const { data: courses } = useData(coursesSchema, '/courses');
  const { data: companies } = useData(contractorsSchema, '/contractors');

  if (!data || !catalog || !permits || !companies || !courses) {
    return (
      <Shell wide open>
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

  const deliver = (
    <Link className="pill main small" to="/entregar">
      Entregar equipo
    </Link>
  );

  return (
    <Shell wide open action={people.length > 0 && deliver}>
      <header className="hero">
        <p>{writtenLong(today)}</p>
        {people.length > 0 ? (
          <>
            <h1>
              {ready.length} de {people.length} personas están al día
            </h1>
            <Progress ready={ready.length} unknown={unknown} total={people.length} />
          </>
        ) : (
          <>
            <h1>Empezá por la lista de tu gente</h1>
            <Link className="pill" to="/personal/carga">
              Cargar desde Excel
            </Link>
          </>
        )}
        <Worker outfit={{ helmet: 'worn', vest: 'worn', gloves: 'worn', shoes: 'worn' }} />
      </header>
      {people.length > 0 && (
        <div className="today">
          <Link className="pill phone-only" to="/entregar">
            Entregar equipo
          </Link>
          <section>
            <h2>Por hacer</h2>
            {courses.courses.length > 0 ? (
              <Task
                tone="stop"
                count={people.filter((person) => needsInduction(person, today)).length}
                to="/personal?ver=induction"
              >
                Les falta la inducción
              </Task>
            ) : (
              <Task tone="do" count={1} to="/ajustes/induccion/planta">
                Crear la inducción
              </Task>
            )}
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
            <Task
              tone="warn"
              count={people.filter((person) => expiresSoon(person, today)).length}
              to="/personal?ver=soon"
            >
              Con algo por vencer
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
          </section>
          {waiting.length > 0 && (
            <section>
              <h2>Quién está pendiente</h2>
              <PeopleList
                people={waiting.slice(0, 6)}
                today={today}
                catalog={catalog}
                permits={permits.permits}
                pending
              />
              <Link className="link" to="/personal">
                Ver a las {people.length} personas
              </Link>
            </section>
          )}
        </div>
      )}
    </Shell>
  );
}

interface ProgressProps {
  ready: number;
  /** Their position asks for nothing yet. */
  unknown: number;
  total: number;
}

/** A small plant gets one piece for each person, and a big one a piece for each group. */
function Progress({ ready, unknown, total }: ProgressProps) {
  const groups = [
    ['go', ready],
    ['warn', unknown],
    ['stop', total - ready - unknown],
  ] as const;
  return (
    <div className="progress" aria-hidden="true">
      {groups.flatMap(([tone, count]) =>
        total <= 40
          ? Array.from({ length: count }, (_, i) => <i key={`${tone}${i}`} className={tone} />)
          : count > 0 && <i key={tone} className={tone} style={{ flexGrow: count }} />,
      )}
    </div>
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
    <Link className="task" to={to}>
      <Sign tone={now} show={shown[now]} size={34} />
      <span>{children}</span>
      <b>{count}</b>
    </Link>
  );
}
