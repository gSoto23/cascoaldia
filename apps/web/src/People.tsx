import { catalogSchema, type PersonState, type Roster } from '@radarepp/schema';
import { Link } from 'react-router';
import { useData } from './api.js';
import { Banner } from './Banner.js';
import { useChosenInSight, useRoster } from './filters.js';
import { PeopleList } from './PeopleList.js';
import { Shell, Waiting } from './Shell.js';

const chips = {
  '': 'Todos',
  missing: 'Les falta equipo',
  induction: 'Sin inducción',
  soon: 'Por vencer',
  contractor: 'Contratistas',
} satisfies Partial<Record<PersonState | '', string>>;

type Chip = keyof typeof chips;
const count = (data: Roster, key: Chip) => (key ? data.counts[key] : data.total);

export function People() {
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const {
    data,
    error,
    reload,
    state = '',
    bar,
    pager,
    choose,
  } = useRoster({
    view: 'all',
    catalog,
  });
  const row = useChosenInSight(state, Boolean(data && catalog));
  if (!data || !catalog) {
    return (
      <Shell wide>
        <Banner title="Usuarios" drawing="people" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const { today, people, permits, total, ready } = data;

  return (
    <Shell wide>
      <Banner
        title="Usuarios"
        drawing="people"
        action={
          <Link className="pill small" to="/personal/nueva">
            Agregar
          </Link>
        }
        links={
          <>
            <Link to="/personal/unirse">Quieren unirse</Link>
            {total > 0 && (
              <>
                <Link to="/pedidos">Pedidos</Link>
                <Link to="/personal/carnes">Carnés</Link>
                <Link to="/personal/carga">Cargar Excel</Link>
                <Link to="/solicitudes">Solicitudes de datos</Link>
              </>
            )}
          </>
        }
      >
        {total > 0 ? `${ready} de ${total} al día` : 'Tu lista está vacía'}
      </Banner>
      {total === 0 ? (
        <div className="part stack">
          <p>Todavía no hay nadie. Cargá tu lista desde Excel o agregá a la primera persona.</p>
          <Link className="pill main" to="/personal/carga">
            Cargar desde Excel
          </Link>
        </div>
      ) : (
        <>
          <div className="chips slide" ref={row} role="group" aria-label="Filtrar">
            {(Object.keys(chips) as Chip[])
              .filter((key) => state === key || count(data, key) > 0)
              .map((key) => (
                <button
                  key={key}
                  aria-pressed={state === key}
                  onClick={() => {
                    choose('ver', key);
                  }}
                >
                  {chips[key]} {count(data, key)}
                </button>
              ))}
          </div>
          {bar}
          <PeopleList people={people} today={today} catalog={catalog} permits={permits} />
          {pager}
        </>
      )}
    </Shell>
  );
}
