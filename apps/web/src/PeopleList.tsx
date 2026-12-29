import type { Catalog, Permits, Person } from '@casco/schema';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { daysUntil } from './dates.js';
import { ExpirationSign, expiration, isMissing, overall, withNames } from './expiration.js';
import { Photo } from './Photo.js';
import { Icon, Sign } from './signs.js';
import { stoppedBy } from './standing.js';

interface ListProps {
  people: Person[];
  today: string;
  catalog: Catalog;
  permits: Permits['permits'];
}

/** One line for each person. A computer also shows a column for each equipment. */
export function PeopleList({ people, today, catalog, permits }: ListProps) {
  const needed = new Set(people.flatMap((person) => person.equipment.map((item) => item.id)));
  const columns = catalog.equipment.filter((item) => needed.has(item.id));
  return (
    <div className="card table">
      <ul className="list" style={{ '--columns': columns.length } as CSSProperties}>
        {columns.length > 0 && (
          <li className="line heads" aria-hidden="true">
            <span />
            {columns.map((item) => (
              <small key={item.id}>
                <Icon name={item.picture} />
                {item.name}
              </small>
            ))}
            <span />
          </li>
        )}
        {people.map((person) => {
          const own = permits.filter((permit) => permit.personId === person.id);
          return (
            <li key={person.id}>
              <Link className="line" to={`/personal/${person.id}`}>
                <span className="row grow">
                  <Photo person={person} size={46} />
                  <span>
                    <b>{person.name}</b>
                    <small>
                      {[person.position.name, contractorsOf(own)].filter(Boolean).join(', ')}
                    </small>
                  </span>
                </span>
                {columns.map((column) => {
                  const item = person.equipment.find((one) => one.id === column.id);
                  return (
                    <span className="cell" key={column.id}>
                      {item && (
                        <ExpirationSign
                          expiresOn={item.expiresOn}
                          today={today}
                          size={32}
                          name={column.name}
                        />
                      )}
                    </span>
                  );
                })}
                <OverallSign person={person} today={today} permits={own} />
                <Summary person={person} today={today} permits={own} catalog={catalog} />
              </Link>
            </li>
          );
        })}
        {people.length === 0 && <li className="line">No hay nadie con ese dato.</li>}
      </ul>
    </div>
  );
}

export const contractorsOf = (permits: Permits['permits'] = []) =>
  permits.map((permit) => permit.contractor.name).join(', ');

interface SignProps {
  person: Person;
  today: string;
  permits: Permits['permits'];
}

/** The sign says it on a phone; the words, on a computer. */
function OverallSign({ person, today, permits }: SignProps) {
  const stopped = stoppedBy(person, permits);
  if (stopped) return <Sign tone="stop" show="cross" size={36} label={stopped} />;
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

function Summary({ person, today, permits, catalog }: SignProps & { catalog: Catalog }) {
  const items = withNames(person, catalog);
  const missing = items.filter((item) => isMissing(item, today));
  const stopped =
    stoppedBy(person, permits) ??
    (missing.length > 0 && `Falta: ${missing.map((item) => item.name.toLowerCase()).join(', ')}`);
  if (stopped) return <b className="summary bad">{stopped}</b>;
  if (items.length === 0) return <b className="summary">Sin equipo elegido</b>;
  const soon = items.filter((item) => expiration(item.expiresOn, today) === 'soon');
  if (soon.length === 0) return <b className="summary good">Al día</b>;
  return (
    <b className="summary">
      {soon
        .map((item) => `${item.name}: ${daysUntil(item.expiresOn ?? today, today)} días`)
        .join(', ')}
    </b>
  );
}
