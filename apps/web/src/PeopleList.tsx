import type { Catalog, Permits, Person } from '@radarepp/schema';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { CourseSign, isPending, stoppingCourses, worstCourse } from './courses.js';
import { daysUntil } from './dates.js';
import {
  ExpirationSign,
  expiration,
  expiresSoon,
  isMissing,
  overall,
  withNames,
} from './expiration.js';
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
  const withCourses = people.some((person) => person.courses.length > 0);
  const columns = catalog.equipment.filter((item) => needed.has(item.id));
  return (
    <div className={`table ${pending ? 'pending' : ''}`}>
      <ul style={{ '--columns': columns.length + (withCourses ? 2 : 1) } as CSSProperties}>
        {people.length > 0 && (
          <li className="line heads" aria-hidden="true">
            <span />
            <small>
              <Icon name="document" />
              Inducción
            </small>
            {withCourses && (
              <small>
                <Icon name="document" />
                Cursos
              </small>
            )}
            {columns.map((item) => (
              <small key={item.id}>
                <Icon name={item.picture} />
                {item.name}
              </small>
            ))}
            <span />
            {pending && <span />}
          </li>
        )}
        {people.map((person) => {
          const own = permits.filter((permit) => permit.personId === person.id);
          const course = worstCourse(person, today);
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
                  {!pending && (
                    <span className="note phone-only">
                      <Summary person={person} today={today} permits={own} catalog={catalog} />
                    </span>
                  )}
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
              {withCourses && (
                <span className="cell">
                  {course ? (
                    <CourseSign course={course} today={today} size={30} named />
                  ) : (
                    <i aria-hidden="true">–</i>
                  )}
                </span>
              )}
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
        {people.length === 0 && <li className="nobody">No hay nadie con ese dato.</li>}
      </ul>
    </div>
  );
}

/** Where the manager fixes the first thing that stops this person. */
function Solve({ person, today, permits }: SignProps) {
  const link = (to: string, text: string, label: string) => (
    <Link className="solve" to={to} aria-label={`${text}: ${label}`}>
      {text}
    </Link>
  );
  const [permit] = permits;
  if (stoppedBy(person, permits)) {
    return permit
      ? link(`/contratistas/${permit.contractor.id}`, 'Ver empresa', permit.contractor.name)
      : link('/contratistas', 'Autorizar', person.name);
  }
  const learning = needsInduction(person, today)
    ? 'Ver inducción'
    : stoppingCourses(person, today).length > 0 && 'Ver curso';
  if (overall(person, today) === 'unknown' && !learning) {
    return link(`/ajustes/puestos/${person.position.id}`, 'Elegir equipo', person.position.name);
  }
  const state = overall(person, today);
  if (state !== 'missing' && (state !== 'soon' || learning)) {
    const soon =
      expiration(person.inductionExpiresOn, today) === 'soon' ? 'Ver inducción' : 'Ver curso';
    return link(`/personal/${person.id}`, learning || soon, person.name);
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
  const [course] = stoppingCourses(person, today);
  if (state !== 'missing' && course) {
    return <Sign tone="stop" show="cross" size={36} label={`Le falta el curso ${course.name}`} />;
  }
  if (state !== 'unknown' && expiresSoon(person, today)) {
    return <Sign tone="warn" show="exclamation" size={40} label="Tiene algo por vencer" />;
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
    default:
      return <Sign tone="go" show="check" size={32} label="Al día" />;
  }
}

/** The columns of a computer already say what is missing. A phone needs the words. */
function Summary({ person, today, permits, catalog }: SignProps & { catalog: Catalog }) {
  const items = withNames(person, catalog);
  const pending = person.courses.filter((one) => !one.required && isPending(one, today));
  const all = [
    { id: '', name: 'Inducción', expiresOn: person.inductionExpiresOn },
    ...person.courses.filter((one) => !pending.includes(one)),
    ...items,
  ];
  const missing = all.filter((item) => isMissing(item, today));
  const stopped = stoppedBy(person, permits);
  if (stopped) return <b className="summary bad">{stopped}</b>;
  if (missing.length > 0) {
    const names = missing.map((item) => item.name.toLowerCase()).join(', ');
    return (
      <b className="summary bad">
        <span className="phone-only">Falta {names}</span>
        <span className="computer-only">
          {missing.length === 1 ? `Falta ${names}` : `Faltan ${missing.length}`}
        </span>
      </b>
    );
  }
  if (items.length === 0) return <b className="summary">Puesto sin equipo</b>;
  const soon = all.filter((item) => expiration(item.expiresOn, today) === 'soon');
  if (soon.length === 0 && pending.length > 0) {
    return (
      <b className="summary">
        <span className="phone-only">
          Por hacer: {pending.map((one) => one.name.toLowerCase()).join(', ')}
        </span>
        <span className="computer-only">
          {pending.length === 1 ? '1 curso' : `${pending.length} cursos`} por hacer
        </span>
      </b>
    );
  }
  if (soon.length === 0) return <b className="summary good">Al día</b>;
  const left = soon.map((item) => ({ ...item, days: daysUntil(item.expiresOn ?? today, today) }));
  return (
    <b className="summary">
      <span className="phone-only">
        {left.map(({ name, days }) => `${name}: ${inDays(days)}`).join(', ')}
      </span>
      <span className="computer-only">
        Vence en {inDays(Math.min(...left.map((item) => item.days)))}
      </span>
    </b>
  );
}

const inDays = (days: number) => (days === 1 ? '1 día' : `${days} días`);
