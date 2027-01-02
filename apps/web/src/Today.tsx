import {
  accidentsSchema,
  catalogSchema,
  contractorsSchema,
  dataRequestsSchema,
  coursesSchema,
  entriesSchema,
  joinsSchema,
  ordersSchema,
  reviewsSchema,
  type PersonState,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link } from 'react-router';
import { useData } from './api.js';
import { longDay } from './dates.js';
import { useChosenInSight, useRoster } from './filters.js';
import { PeopleList } from './PeopleList.js';
import { Shell, Waiting } from './Shell.js';
import { Sign, type Tone } from './signs.js';
import { standing } from './standing.js';
import { Worker } from './Worker.js';

/** The first ones fit in a screen. The rest shows when asked. */
const FIRST = 10;

/** How the plant is, and what waits for the manager. */
export function Today() {
  const [all, setAll] = useState(false);
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data, error, reload, state, bar, pager } = useRoster({
    view: 'pending',
    catalog,
    ...(all ? {} : { size: FIRST }),
  });
  const { data: courses } = useData(coursesSchema, '/courses');
  const { data: companies } = useData(contractorsSchema, '/contractors');
  const { data: orders } = useData(ordersSchema, '/orders?days=30');
  const { data: log } = useData(entriesSchema, '/entries');
  const { data: asked } = useData(dataRequestsSchema, '/requests');
  const { data: hurt } = useData(accidentsSchema, '/accidents');
  const { data: joining } = useData(joinsSchema, '/joins');
  const { data: reviews } = useData(reviewsSchema, '/station-reviews');
  const loaded =
    data && reviews && asked && hurt && joining && catalog && companies && courses && log && orders;
  const row = useChosenInSight(state, Boolean(loaded));

  if (!loaded) {
    return (
      <Shell wide>
        <h1>Hoy</h1>
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }

  const { today, people, permits, total, ready, counts, found, inView } = data;
  const { contractors } = companies;
  const unanswered = asked.requests.filter((one) => one.state === 'open');
  const late = unanswered.some((one) => one.dueOn < today);
  const untold = hurt.accidents.flatMap(({ insurerDueOn }) => insurerDueOn ?? []);
  const stopped = contractors.filter((one) => standing(one.requirements, today) === 'stop').length;
  /** Touching a task about people leaves only those in the table. */
  const task = (key: PersonState, tone: TaskProps['tone'], text: string) => (
    <Task
      tone={tone}
      count={counts[key]}
      to={state === key ? '/hoy' : `/hoy?ver=${key}`}
      current={state === key}
    >
      {text}
    </Task>
  );

  const deliver = (
    <Link className="pill main small" to="/entregar">
      Entregar equipo
    </Link>
  );

  return (
    <Shell wide action={total > 0 && deliver}>
      <header className="hero">
        <p>{longDay(today)}</p>
        {total > 0 ? (
          <>
            <h1>
              {ready} de {total} personas están al día
            </h1>
            <Progress ready={ready} unknown={counts.unknown} total={total} />
          </>
        ) : (
          <>
            <h1>Empezá por la lista de tu gente</h1>
            <Link className="pill" to="/personal/carga">
              Cargar desde Excel
            </Link>
            {joining.joins.length > 0 && (
              <Link to="/personal/unirse">Quieren unirse: {joining.joins.length}</Link>
            )}
          </>
        )}
        <Worker outfit={{ helmet: 'worn', vest: 'worn', gloves: 'worn', shoes: 'worn' }} />
      </header>
      {total > 0 && (
        <div className="today">
          <Link className="pill phone-only" to="/entregar">
            Entregar equipo
          </Link>
          <section className="tasks" aria-label="Por hacer">
            <h2>Por hacer</h2>
            <div ref={row}>
              {task('induction', 'stop', 'Sin inducción')}
              {task('course', data.courseStops ? 'stop' : 'do', 'Cursos por hacer')}
              {task('missing', 'stop', 'Falta equipo')}
              {task('soon', 'warn', 'Por vencer')}
              <Task tone="warn" count={counts.unknown} to="/ajustes/puestos">
                Puesto sin equipo
              </Task>
              {courses.courses.length === 0 && (
                <Task tone="do" count={1} to="/ajustes/induccion/planta">
                  Crear la inducción
                </Task>
              )}
              <Task tone="do" count={joining.joins.length} to="/personal/unirse">
                Quieren unirse
              </Task>
              <Task tone="do" count={counts.photo} to="/personal?ver=photo">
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
              <Task
                tone={untold.some((dueOn) => dueOn < today) ? 'stop' : 'warn'}
                count={untold.length}
                to="/accidentes"
              >
                Avisar al INS
              </Task>
              <Task tone={late ? 'stop' : 'do'} count={unanswered.length} to="/solicitudes">
                Solicitudes de datos
              </Task>
              <Task tone="stop" count={stopped} to="/contratistas">
                Contratistas
              </Task>
              <Task tone="stop" count={reviews.waiting.length} to="/estacion-detenidos">
                Detenidos en la estación
              </Task>
              <Task tone="stop" count={log.stillStopped} to="/ingresos?ver=no">
                No pasaron hoy
              </Task>
            </div>
          </section>
          {inView > 0 && (
            <section className="stack">
              <h2>Quién está pendiente</h2>
              {bar}
              <PeopleList
                people={people}
                today={today}
                catalog={catalog}
                permits={permits}
                pending
              />
              {all && pager}
              <div className="links">
                {!all && found > FIRST && (
                  <button
                    className="link"
                    onClick={() => {
                      setAll(true);
                    }}
                  >
                    Mostrar las {found} personas
                  </button>
                )}
                <Link to="/personal">Ver todo el personal</Link>
              </div>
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
/** Something that waits, and where it is solved. */
export function Task({ tone, count, to, current, children }: TaskProps) {
  if (count === 0) return null;
  return (
    <Link className="task" to={to} replace={to.startsWith('/hoy')} aria-current={current}>
      <Sign tone={tone} show={shapes[tone]} size={24} />
      {children}
      <b>{count}</b>
    </Link>
  );
}
