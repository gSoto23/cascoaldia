import { catalogSchema, peopleSchema, permitsSchema, type Person } from '@casco/schema';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useData } from './api.js';
import { expiresSoon, overall } from './expiration.js';
import { needsInduction } from './standing.js';
import { contractorsOf, PeopleList } from './PeopleList.js';
import { Shell, Waiting } from './Shell.js';

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const filters = {
  all: 'Todos',
  missing: 'Les falta equipo',
  induction: 'Sin inducción',
  soon: 'Por vencer',
  contractor: 'Contratistas',
} as const;
type Filter = keyof typeof filters;

export function People() {
  const { data, error, reload } = useData(peopleSchema, '/people');
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: permits } = useData(permitsSchema, '/permits');
  const [search, setSearch] = useState('');
  // In the address, so other screens can open one, and going back keeps it.
  const [params, setParams] = useSearchParams();
  const filter =
    (Object.keys(filters) as Filter[]).find((key) => key === params.get('ver')) ?? 'all';

  if (!data || !catalog || !permits) {
    return (
      <Shell wide open>
        <h1>Personal</h1>
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }

  const { today, people } = data;
  const matches = (person: Person, by: Filter) => {
    switch (by) {
      case 'all':
        return true;
      case 'contractor':
        return person.kind === by;
      case 'induction':
        return needsInduction(person, today);
      case 'soon':
        return expiresSoon(person, today);
      case 'missing':
        return overall(person, today) === by;
    }
  };
  const permitsOf = (person: Person) =>
    permits.permits.filter((permit) => permit.personId === person.id);
  const found = people.filter(
    (person) =>
      matches(person, filter) &&
      plain(
        `${person.name} ${person.position.name} ${person.employeeNumber ?? ''} ${contractorsOf(permitsOf(person))}`,
      ).includes(plain(search.trim())),
  );

  return (
    <Shell wide open>
      <div className="row spread">
        <h1>Personal</h1>
        <Link className="pill main small" to="/personal/nueva">
          Agregar
        </Link>
      </div>
      {people.length === 0 ? (
        <div className="card stack">
          <p>Todavía no hay nadie. Cargá tu lista desde Excel o agregá a la primera persona.</p>
          <Link className="pill main" to="/personal/carga">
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
                  setParams(key === 'all' ? {} : { ver: key }, { replace: true });
                }}
              >
                {filters[key]} {people.filter((person) => matches(person, key)).length}
              </button>
            ))}
          </div>
          <PeopleList people={found} today={today} catalog={catalog} permits={permits.permits} />
          <div className="links">
            <Link to="/personal/carga">Cargar desde Excel</Link>
            <Link to="/personal/carnes">Imprimir los carnés</Link>
          </div>
        </>
      )}
    </Shell>
  );
}
