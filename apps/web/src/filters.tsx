import {
  type Catalog,
  PAGE,
  PERSON_STATES,
  type RosterQuery,
  rosterSchema,
} from '@radarepp/schema';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useData, useSettled } from './api.js';
import { Pager } from './Pager.js';
import { Icon } from './signs.js';

/** Only what was chosen goes in the address of the question. */
export const rosterPath = (query: Partial<RosterQuery>) =>
  `/people?${new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])),
  )}`;

/** The row slides on a phone: the one that filters the table stays in sight. */
export function useChosenInSight(state: string | undefined, loaded: boolean) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chosen = row.current?.querySelector('[aria-current="true"], [aria-pressed="true"]');
    chosen?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [state, loaded]);
  return row;
}

interface SearchProps {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
}

export function Search({ value, onChange, placeholder = 'Nombre, puesto o cédula' }: SearchProps) {
  return (
    <label className="search">
      <Icon name="search" size={20} />
      <input
        type="search"
        aria-label="Buscar"
        placeholder={placeholder}
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

const isId = (text: string | null) => text !== null && /^[\da-f-]{36}$/.test(text);

interface Input {
  view: RosterQuery['view'];
  catalog: Catalog | undefined;
  size?: number;
}

/**
 * One page of the people. The filters live in the address, so other screens can open one, and
 * going back keeps them.
 */
export function useRoster({ view, catalog, size = PAGE }: Input) {
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const state = PERSON_STATES.find((key) => key === params.get('ver'));
  const idAt = (key: string) => (isId(params.get(key)) ? (params.get(key) ?? '') : '');
  const position = idAt('puesto');
  const lacking = idAt('falta');
  const { data, error, reload } = useData(
    rosterSchema,
    rosterPath({
      view,
      search: useSettled(search.trim()),
      state,
      position,
      lacking,
      page: Math.max(1, Math.trunc(Number(params.get('pagina'))) || 1),
      size,
    }),
  );

  const choose = (key: 'ver' | 'puesto' | 'falta' | 'pagina', value: string) => {
    const next = new URLSearchParams(params);
    // Another filter makes another list, from its beginning.
    next.delete('pagina');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const write = (text: string) => {
    setSearch(text);
    if (params.has('pagina')) choose('pagina', '');
  };
  // A computer always shows them.
  const [open, setOpen] = useState(Boolean(position || lacking));
  const active = Boolean(state ?? (position || lacking || search));

  const bar = (
    <div className={`filters ${open ? 'open' : ''}`} role="search">
      <Search value={search} onChange={write} />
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
        {catalog?.positions.map((one) => (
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
        {catalog?.equipment.map((one) => (
          <option key={one.id} value={one.id}>
            Falta: {one.name}
          </option>
        ))}
      </select>
      {active && data && (
        <p role="status">
          {data.found} de {data.inView} personas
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

  const pager = data && (
    <Pager
      page={data.page}
      found={data.found}
      size={size}
      onChange={(page) => {
        choose('pagina', page > 1 ? String(page) : '');
      }}
    />
  );

  return { data, error, reload, state, bar, pager, choose };
}
