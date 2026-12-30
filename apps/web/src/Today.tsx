import {
  type Catalog,
  catalogSchema,
  contractorsSchema,
  coursesSchema,
  type Entries,
  entriesSchema,
  ordersSchema,
  peopleSchema,
  type Permits,
  permitsSchema,
  type Person,
} from '@radarepp/schema';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useData } from './api.js';
import { hasPendingCourse, stoppingCourses } from './courses.js';
import { expiresSoon, nextExpiration } from './expiration.js';
import { type State, states, useFilters } from './filters.js';
import { PeopleList } from './PeopleList.js';
import { longDay } from './dates.js';
import { Shell, Waiting } from './Shell.js';
import { Sign, type Tone } from './signs.js';
import { isReady, standing } from './standing.js';
import { Worker } from './Worker.js';

/** How the plant is, and what waits for the manager. */
export function Today() {
  const { data, error, reload } = useData(peopleSchema, '/people');
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: permits } = useData(permitsSchema, '/permits');
  const { data: courses } = useData(coursesSchema, '/courses');
  const { data: companies } = useData(contractorsSchema, '/contractors');
  const { data: orders } = useData(ordersSchema, '/orders?days=30');
  const { data: log } = useData(entriesSchema, '/entries');

  if (!data || !catalog || !permits || !companies || !courses || !log || !orders) {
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
  // Who cannot enter comes first, and then what expires sooner.
  const urgency = (person: Person) => (ready.includes(person) ? nextExpiration(person, today) : '');
  const pending = people
    .filter(
      (person) =>
        !ready.includes(person) || expiresSoon(person, today) || hasPendingCourse(person, today),
    )
    .map((person) => ({ person, urgency: urgency(person) }))
    .sort(
      (a, b) =>
        a.urgency.localeCompare(b.urgency) || a.person.name.localeCompare(b.person.name, 'es'),
    )
    .map(({ person }) => person);
  const unknown = people.filter((person) => states.unknown(person, today)).length;
  const stopped = contractors.filter((one) => standing(one.requirements, today) === 'stop').length;

  const deliver = (
    <Link className="pill main small" to="/entregar">
      Entregar equipo
    </Link>
  );

  return (
    <Shell wide action={people.length > 0 && deliver}>
      <header className="hero">
        <p>{longDay(today)}</p>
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
          <Pending
            people={pending}
            today={today}
            catalog={catalog}
            permits={permits.permits}
            others={
              <>
                <Task tone="warn" count={unknown} to="/ajustes/puestos">
                  Puesto sin equipo
                </Task>
                {courses.courses.length === 0 && (
                  <Task tone="do" count={1} to="/ajustes/induccion/planta">
                    Crear la inducción
                  </Task>
                )}
                <Task
                  tone="do"
                  count={people.filter((person) => states.photo(person)).length}
                  to="/personal?ver=photo"
                >
                  Fotos por aprobar
                </Task>
                <Task
                  tone="do"
                  count={contractors.reduce((sum, one) => sum + one.waiting, 0)}
                  to="/contratistas"
                >
                  Por revisar
                </Task>
                <Task
                  tone="do"
                  count={orders.replacements.filter((one) => !one.ordered).length}
                  to="/pedidos"
                >
                  Piden reemplazo
                </Task>
                <Task
                  tone="do"
                  count={orders.needs
                    .flatMap((one) => one.sizes)
                    .reduce((sum, one) => sum + one.needed, 0)}
                  to="/pedidos"
                >
                  Por pedir
                </Task>
                <Task tone="stop" count={stopped} to="/contratistas">
                  Empresas
                </Task>
                <Task tone="stop" count={stoppedToday(log.entries)} to="/ingresos?ver=no">
                  No pasaron hoy
                </Task>
              </>
            }
          />
        </div>
      )}
    </Shell>
  );
}

/** People, not tries: someone who solved it and passed no longer counts. */
function stoppedToday(entries: Entries['entries']): number {
  // The newest comes first.
  const last = new Map([...entries].reverse().map(({ person, passed }) => [person?.id, passed]));
  return [...last].filter(([id, passed]) => id && !passed).length;
}

interface PendingProps {
  people: Person[];
  today: string;
  catalog: Catalog;
  permits: Permits['permits'];
  /** Tasks that are solved in another screen. */
  others: ReactNode;
}

/** The first ones fit in a screen. The rest shows when asked. */
const FIRST = 10;

/** What waits for the manager. Touching a task about people leaves only those in the table. */
function Pending({ people, today, catalog, permits, others }: PendingProps) {
  const { found, state, bar } = useFilters({ people, today, catalog, permits });
  const [all, setAll] = useState(false);
  const task = (key: State, tone: TaskProps['tone'], text: string) => (
    <Task
      tone={tone}
      count={people.filter((person) => states[key](person, today)).length}
      to={state === key ? '/hoy' : `/hoy?ver=${key}`}
      current={state === key}
    >
      {text}
    </Task>
  );
  const shown = all ? found : found.slice(0, FIRST);

  // The row slides on a phone: the task that filters the table stays in sight.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const current = row.current?.querySelector('[aria-current="true"]');
    current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [state]);

  return (
    <>
      <section className="tasks" aria-label="Por hacer">
        <h2>Por hacer</h2>
        <div ref={row}>
          {task('induction', 'stop', 'Sin inducción')}
          {task(
            'course',
            people.some((person) => stoppingCourses(person, today).length > 0) ? 'stop' : 'do',
            'Cursos por hacer',
          )}
          {task('missing', 'stop', 'Falta equipo')}
          {task('soon', 'warn', 'Por vencer')}
          {others}
        </div>
      </section>
      {people.length > 0 && (
        <section className="stack">
          <h2>Quién está pendiente</h2>
          {bar}
          <PeopleList people={shown} today={today} catalog={catalog} permits={permits} pending />
          <div className="links">
            {shown.length < found.length && (
              <button
                className="link"
                onClick={() => {
                  setAll(true);
                }}
              >
                Mostrar las {found.length} personas
              </button>
            )}
            <Link to="/personal">Ver todo el personal</Link>
          </div>
        </section>
      )}
    </>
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

interface TaskProps {
  tone: Exclude<Tone, 'go'>;
  count: number;
  to: string;
  /** It is filtering the table right now. */
  current?: boolean;
  children: string;
}

const shapes = { stop: 'cross', do: 'document', warn: 'exclamation' } as const;

/** With nothing left to do, it goes away. */
function Task({ tone, count, to, current, children }: TaskProps) {
  if (count === 0) return null;
  return (
    <Link className="task" to={to} replace={to.startsWith('/hoy')} aria-current={current}>
      <Sign tone={tone} show={shapes[tone]} size={24} />
      {children}
      <b>{count}</b>
    </Link>
  );
}
