import { catalogSchema, peopleSchema, type Person } from '@casco/schema';
import { useState } from 'react';
import { Link } from 'react-router';
import { useData } from './api.js';
import { ExpirationSign, isMissing, overall, withNames } from './expiration.js';
import { Photo } from './Photo.js';
import { Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const filters = { all: 'Todos', missing: 'Les falta equipo', soon: 'Por vencer' } as const;
type Filter = keyof typeof filters;

export function People() {
  const { data, error, reload } = useData(peopleSchema, '/people');
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  if (!data) {
    return (
      <Shell>
        <h1>Personal</h1>
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }

  const { today, people } = data;
  const matches = (person: Person, by: Filter) => by === 'all' || overall(person, today) === by;
  const found = people.filter(
    (person) =>
      matches(person, filter) &&
      plain(`${person.name} ${person.position.name} ${person.employeeNumber}`).includes(
        plain(search.trim()),
      ),
  );

  return (
    <Shell>
      <div className="row spread">
        <h1>Personal</h1>
        <Link className="pill blue small" to="/personal/nueva">
          Agregar
        </Link>
      </div>
      {people.length === 0 ? (
        <div className="card stack">
          <p>Todavía no hay nadie. Cargá tu lista desde Excel o agregá a la primera persona.</p>
          <Link className="pill blue" to="/personal/carga">
            Cargar desde Excel
          </Link>
        </div>
      ) : (
        <>
          <label className="search">
            Buscar
            <input
              type="search"
              autoComplete="off"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
            />
          </label>
          <div className="chips" role="group" aria-label="Filtrar">
            {(Object.keys(filters) as Filter[]).map((key) => (
              <button
                key={key}
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                }}
              >
                {filters[key]} {people.filter((person) => matches(person, key)).length}
              </button>
            ))}
          </div>
          <ul className="card list">
            {found.map((person) => (
              <li key={person.id}>
                <Link className="line" to={`/personal/${person.id}`}>
                  <Photo person={person} size={46} />
                  <span className="grow">
                    <b>{person.name}</b>
                    <small>{person.position.name}</small>
                  </span>
                  {catalog && (
                    <span className="needs">
                      {withNames(person, catalog).map((item) => (
                        <span key={item.id}>
                          <ExpirationSign expiresOn={item.expiresOn} today={today} size={30} />
                          <small>{item.name}</small>
                        </span>
                      ))}
                    </span>
                  )}
                  <OverallSign person={person} today={today} />
                </Link>
              </li>
            ))}
            {found.length === 0 && <li className="line">No hay nadie con ese dato.</li>}
          </ul>
          <div className="links">
            <Link to="/personal/carga">Cargar desde Excel</Link>
            <Link to="/personal/carnes">Imprimir los carnés</Link>
          </div>
        </>
      )}
    </Shell>
  );
}

export function OverallSign({ person, today }: { person: Person; today: string }) {
  switch (overall(person, today)) {
    case 'unknown':
      return (
        <Sign tone="warn" show="exclamation" size={40} label="Su puesto no tiene equipo elegido" />
      );
    case 'missing': {
      const count = person.equipment.filter((item) => isMissing(item, today)).length;
      return <Sign tone="stop" show="cross" size={36} label={`Le falta equipo: ${count}`} />;
    }
    case 'soon':
      return <Sign tone="warn" show="exclamation" size={40} label="Tiene equipo por vencer" />;
    case 'good':
      return <Sign tone="go" show="check" size={32} label="Equipo al día" />;
  }
}
