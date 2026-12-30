import {
  type Catalog,
  catalogSchema,
  type People as PeopleData,
  peopleSchema,
  type Permits,
  permitsSchema,
} from '@radarepp/schema';
import { Link } from 'react-router';
import { useData } from './api.js';
import { type State, states, useChosenInSight, useFilters } from './filters.js';
import { PeopleList } from './PeopleList.js';
import { Shell, Waiting } from './Shell.js';

const chips = {
  '': 'Todos',
  missing: 'Les falta equipo',
  induction: 'Sin inducción',
  soon: 'Por vencer',
  contractor: 'Contratistas',
} satisfies Partial<Record<State | '', string>>;

export function People() {
  const { data, error, reload } = useData(peopleSchema, '/people');
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: permits } = useData(permitsSchema, '/permits');
  if (data && catalog && permits) {
    return <Ready data={data} catalog={catalog} permits={permits.permits} />;
  }
  return (
    <Shell wide>
      <h1>Usuarios</h1>
      <Waiting error={error} onRetry={reload} />
    </Shell>
  );
}

interface ReadyProps {
  data: PeopleData;
  catalog: Catalog;
  permits: Permits['permits'];
}

function Ready({ data: { today, people }, catalog, permits }: ReadyProps) {
  const { found, state = '', bar, choose } = useFilters({ people, today, catalog, permits });
  const row = useChosenInSight(state);
  const count = (key: keyof typeof chips) =>
    people.filter((person) => !key || states[key](person, today)).length;

  return (
    <Shell wide>
      <div className="row spread title">
        <h1>Usuarios</h1>
        {people.length > 0 && (
          <div className="links">
            <Link to="/pedidos">Pedidos</Link>
            <Link to="/personal/carnes">Carnés</Link>
            <Link to="/personal/carga">Cargar Excel</Link>
          </div>
        )}
        <Link className="pill main small" to="/personal/nueva">
          Agregar
        </Link>
      </div>
      {people.length === 0 ? (
        <div className="part stack">
          <p>Todavía no hay nadie. Cargá tu lista desde Excel o agregá a la primera persona.</p>
          <Link className="pill main" to="/personal/carga">
            Cargar desde Excel
          </Link>
        </div>
      ) : (
        <>
          <div className="chips slide" ref={row} role="group" aria-label="Filtrar">
            {(Object.keys(chips) as (keyof typeof chips)[])
              .filter((key) => state === key || count(key) > 0)
              .map((key) => (
                <button
                  key={key}
                  aria-pressed={state === key}
                  onClick={() => {
                    choose('ver', key);
                  }}
                >
                  {chips[key]} {count(key)}
                </button>
              ))}
          </div>
          {bar}
          <PeopleList people={found} today={today} catalog={catalog} permits={permits} />
        </>
      )}
    </Shell>
  );
}
