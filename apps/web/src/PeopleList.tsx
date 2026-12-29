import type { Catalog, Permits, Person } from '@casco/schema';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { daysUntil } from './dates.js';
import { ExpirationSign, expiration, isMissing, overall, withNames } from './expiration.js';
import { Photo } from './Photo.js';
import { Icon, Sign } from './signs.js';
import { needsInduction, stoppedBy } from './standing.js';

interface ListProps {
  people: Person[];
  today: string;
  catalog: Catalog;
  permits: Permits['permits'];
  /** Says what each one lacks, with a way to solve it. */
  pending?: boolean;
}

/** One line for each person. A computer also shows a column for each equipment. */
export function PeopleList({ people, today, catalog, permits, pending }: ListProps) {
  const needed = new Set(people.flatMap((person) => person.equipment.map((item) => item.id)));
  const columns = catalog.equipment.filter((item) => needed.has(item.id));
  return (
    <div className={`table ${pending ? 'pending' : ''}`}>
      <ul style={{ '--columns': columns.length + 1 } as CSSProperties}>
        {people.length > 0 && (
          <li className="line heads" aria-hidden="true">
            <span />
            <small>
              <Icon name="document" />
              Inducción
            </small>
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
            <li className="line" key={person.id}>
              <span className="row grow">
                {!pending && <Photo person={person} size={46} />}
                <span>
                  {/* Covers the whole line. */}
                  <Link className="cover" to={`/personal/${person.id}`}>
                    {person.name}
                  </Link>
                  <small>
                    {[person.position.name, contractorsOf(own)].filter(Boolean).join(', ')}
                  </small>
                </span>
              </span>
              <span className="cell">
                <ExpirationSign
                  expiresOn={person.inductionExpiresOn}
                  today={today}
                  size={30}
                  name="Inducción"
                  missing="Sin hacer"
                />
              </span>
              {columns.map((column) => {
                const item = person.equipment.find((one) => one.id === column.id);
                return (
                  <span className="cell" key={column.id}>
                    {item ? (
                      <ExpirationSign
                        expiresOn={item.expiresOn}
                        today={today}
                        size={30}
                        name={column.name}
                      />
                    ) : (
                      <i aria-hidden="true">–</i>
                    )}
                  </span>
                );
              })}
              {!pending && <OverallSign person={person} today={today} permits={own} />}
              <Summary person={person} today={today} permits={own} catalog={catalog} />
              {pending && <Solve person={person} today={today} permits={own} />}
            </li>
          );
        })}
        {people.length === 0 && <li className="line">No hay nadie con ese dato.</li>}
      </ul>
    </div>
  );
}

/** Where the manager fixes the first thing that stops this person. */
function Solve({ person, today, permits }: SignProps) {
  const link = (to: string, text: string, label: string) => (
    <Link className="link solve" to={to} aria-label={`${text}: ${label}`}>
      {text}
    </Link>
  );
  const [permit] = permits;
  if (stoppedBy(person, permits)) {
    return permit
      ? link(`/contratistas/${permit.contractor.id}`, 'Ver empresa', permit.contractor.name)
      : link('/contratistas', 'Autorizar', person.name);
  }
  if (overall(person, today) === 'unknown' && !needsInduction(person, today)) {
    return link(`/ajustes/puestos/${person.position.id}`, 'Elegir', person.position.name);
  }
  if (!person.equipment.some((item) => isMissing(item, today))) {
    return link(`/personal/${person.id}`, 'Inducción', person.name);
  }
  return person.kind === 'contractor'
    ? link(`/personal/${person.id}/revisar`, 'Revisar', person.name)
    : link(`/entregar/${person.id}`, 'Entregar', person.name);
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
  const state = overall(person, today);
  if (state !== 'missing' && needsInduction(person, today)) {
    return <Sign tone="stop" show="cross" size={36} label="Le falta la inducción" />;
  }
  switch (state) {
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
      return <Sign tone="go" show="check" size={32} label="Al día" />;
  }
}

function Summary({ person, today, permits, catalog }: SignProps & { catalog: Catalog }) {
  const items = withNames(person, catalog);
  const missing = [
    ...(needsInduction(person, today) ? ['inducción'] : []),
    ...items.filter((item) => isMissing(item, today)).map((item) => item.name.toLowerCase()),
  ];
  const stopped =
    stoppedBy(person, permits) ?? (missing.length > 0 && `Falta ${missing.join(', ')}`);
  if (stopped) return <b className="summary bad">{stopped}</b>;
  if (items.length === 0) return <b className="summary">Puesto sin equipo elegido</b>;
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
