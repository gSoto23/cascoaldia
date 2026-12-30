import {
  contractorsSchema,
  plain,
  type ReportKind,
  reportKindSchema,
  reportPeopleSchema,
} from '@radarepp/schema';
import { useState } from 'react';
import { useData, useSettled } from './api.js';
import { today as now } from './dates.js';
import { Download } from './Download.js';
import { Banner } from './Banner.js';
import { Shell, Waiting } from './Shell.js';
import { Icon } from './signs.js';

const kinds: Record<ReportKind, string> = {
  entries: 'Ingresos',
  deliveries: 'Entregas firmadas',
  inductions: 'Inducciones y cursos',
};

/** The history of someone, of a contractor, or of everyone between two days. */
export function Reports() {
  const { data: companies, error, reload } = useData(contractorsSchema, '/contractors');
  return (
    <Shell wide>
      <Banner title="Reportes" drawing="reports" back="/ingresos">
        En PDF o en Excel
      </Banner>
      {companies ? (
        <div className="topics-list">
          <Between />
          <OnePerson />
          <OneContractor contractors={companies.contractors} />
        </div>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}

const FEW = 8;

/** A few fit in sight. Many are searched, like the people. */
function OneContractor({ contractors }: { contractors: { id: string; name: string }[] }) {
  const [search, setSearch] = useState('');
  const found = contractors.filter(({ name }) => plain(name).includes(plain(search.trim())));
  return (
    <section className="split">
      <div>
        <h2>Un contratista</h2>
        <p className="muted">Sus documentos, su gente y los ingresos.</p>
      </div>
      <div>
        {contractors.length > FEW && (
          <SearchBox
            label="Buscar un contratista"
            placeholder="Nombre de la empresa"
            value={search}
            onChange={setSearch}
          />
        )}
        <ul className="list">
          {found.slice(0, FEW).map(({ id, name }) => (
            <li key={id} className="line result">
              <b className="grow">{name}</b>
              <Download path={`contractors/${id}`} label={`Historial de ${name}`} />
            </li>
          ))}
          {found.length > FEW && (
            <li className="line">Hay {found.length}. Buscá la empresa por su nombre.</li>
          )}
          {found.length === 0 && (
            <li className="line">
              {contractors.length > 0
                ? 'No hay ninguna con ese nombre.'
                : 'Todavía no hay contratistas.'}
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

interface SearchBoxProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

function SearchBox({ label, placeholder, value, onChange }: SearchBoxProps) {
  return (
    <label className="search">
      <Icon name="search" size={20} />
      <input
        type="search"
        aria-label={label}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

function OnePerson() {
  const [search, setSearch] = useState('');
  const wanted = useSettled(search.trim());
  const { data, error } = useData(
    reportPeopleSchema,
    `/reports/people?${new URLSearchParams({ search: wanted })}`,
  );
  const { people = [], found = 0 } = data ?? {};
  return (
    <section className="split">
      <div>
        <h2>Una persona</h2>
        <p className="muted">Su historial completo. También aparece quien ya no trabaja aquí.</p>
      </div>
      <div>
        <SearchBox
          label="Buscar"
          placeholder="Nombre o cédula"
          value={search}
          onChange={setSearch}
        />
        <ul className="list">
          {people.map(({ id, name, position, active }) => (
            <li key={id} className="line result">
              <span className="grow">
                <b>{name}</b>
                <small>{active ? position : `${position}. Ya no viene a la planta`}</small>
              </span>
              <Download path={`people/${id}`} label={`Historial de ${name}`} />
            </li>
          ))}
          {found > people.length && (
            <li className="line">Hay {found}. Escribí más letras para encontrar a la persona.</li>
          )}
          {wanted && data && found === 0 && <li className="line">No hay nadie con ese dato.</li>}
          {error && <li className="line bad">{error}</li>}
        </ul>
      </div>
    </section>
  );
}

function Between() {
  const today = now();
  const [kind, setKind] = useState<ReportKind>('entries');
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const backwards = from > to;
  return (
    <section className="split">
      <div>
        <h2>Entre dos fechas</h2>
        <p className="muted">Lo de toda la planta en esos días.</p>
      </div>
      <div className="stack">
        <div className="chips" role="group" aria-label="Qué querés sacar">
          {reportKindSchema.options.map((one) => (
            <button
              key={one}
              aria-pressed={one === kind}
              onClick={() => {
                setKind(one);
              }}
            >
              {kinds[one]}
            </button>
          ))}
        </div>
        <div className="range">
          <label>
            Desde
            <input
              type="date"
              value={from}
              max={today}
              onChange={(event) => {
                setFrom(event.target.value);
              }}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              value={to}
              max={today}
              onChange={(event) => {
                setTo(event.target.value);
              }}
            />
          </label>
        </div>
        {!from || !to || backwards ? (
          <p className="bad" role="alert">
            {backwards ? 'La primera fecha va antes que la segunda.' : 'Elegí las dos fechas.'}
          </p>
        ) : (
          <Download
            path={`between/${kind}`}
            query={`?from=${from}&to=${to}`}
            label={`${kinds[kind]} entre las dos fechas`}
          />
        )}
      </div>
    </section>
  );
}
