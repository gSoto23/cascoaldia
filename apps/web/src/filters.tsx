import type { Catalog, Permits, Person } from '@radarepp/schema';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { hasPendingCourse } from './courses.js';
import { expiresSoon, isMissing, overall } from './expiration.js';
import { idNumberText } from './IdNumber.js';
import { contractorsOf } from './PeopleList.js';
import { Icon } from './signs.js';
import { needsInduction } from './standing.js';

/** What a person can be filtered by with one touch. */
export const states = {
  missing: (person: Person, today: string) => overall(person, today) === 'missing',
  induction: needsInduction,
  course: hasPendingCourse,
  soon: expiresSoon,
  unknown: (person: Person, today: string) => overall(person, today) === 'unknown',
  contractor: (person: Person) => person.kind === 'contractor',
  photo: (person: Person) => person.proposedPhotoId !== null,
};
export type State = keyof typeof states;

export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The row slides on a phone: the one that filters the table stays in sight. */
export function useChosenInSight(state?: string) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chosen = row.current?.querySelector('[aria-current="true"], [aria-pressed="true"]');
    chosen?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [state]);
  return row;
}

interface SearchProps {
  value: string;
  onChange: (text: string) => void;
}

export function Search({ value, onChange }: SearchProps) {
  return (
    <label className="search">
      <Icon name="search" size={20} />
      <input
        type="search"
        aria-label="Buscar"
        placeholder="Nombre, puesto o cédula"
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

interface Input {
  people: Person[];
  today: string;
  catalog: Catalog;
  permits: Permits['permits'];
}

/** The filters live in the address, so other screens can open one, and going back keeps them. */
export function useFilters({ people, today, catalog, permits }: Input) {
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const state = (Object.keys(states) as State[]).find((key) => key === params.get('ver'));
  const position = catalog.positions.find((one) => one.id === params.get('puesto'))?.id ?? '';
  const lacking = catalog.equipment.find((one) => one.id === params.get('falta'))?.id ?? '';

  const choose = (key: 'ver' | 'puesto' | 'falta', value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const textOf = (person: Person) => {
    const own = permits.filter((permit) => permit.personId === person.id);
    return `${person.name} ${person.position.name} ${idNumberText(person.idNumber)} ${contractorsOf(own)}`;
  };
  const found = people.filter(
    (person) =>
      (!state || states[state](person, today)) &&
      (!position || person.position.id === position) &&
      (!lacking ||
        person.equipment.some((item) => item.id === lacking && isMissing(item, today))) &&
      plain(textOf(person)).includes(plain(search.trim())),
  );
  // A computer always shows them.
  const [open, setOpen] = useState(Boolean(position || lacking));
  const active = Boolean(state ?? (position || lacking || search));

  const bar = (
    <div className={`filters ${open ? 'open' : ''}`} role="search">
      <Search value={search} onChange={setSearch} />
      <button
        className="phone-only"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        Filtrar
      </button>
      <select
        aria-label="Filtrar por puesto"
        value={position}
        onChange={(event) => {
          choose('puesto', event.target.value);
        }}
      >
        <option value="">Puesto</option>
        {catalog.positions.map((one) => (
          <option key={one.id} value={one.id}>
            {one.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Filtrar por equipo que falta"
        value={lacking}
        onChange={(event) => {
          choose('falta', event.target.value);
        }}
      >
        <option value="">Equipo que falta</option>
        {catalog.equipment.map((one) => (
          <option key={one.id} value={one.id}>
            Falta: {one.name}
          </option>
        ))}
      </select>
      {active && (
        <p role="status">
          {found.length} de {people.length} personas
          <button
            className="link"
            onClick={() => {
              setSearch('');
              setParams({}, { replace: true });
            }}
          >
            Quitar filtros
          </button>
        </p>
      )}
    </div>
  );

  return { found, state, bar, choose };
}
