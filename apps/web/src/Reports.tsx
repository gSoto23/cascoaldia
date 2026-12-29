import {
  contractorsSchema,
  type ReportKind,
  reportKindSchema,
  type ReportPeople,
  reportPeopleSchema,
} from '@radarepp/schema';
import { useState } from 'react';
import { useData } from './api.js';
import { idNumberText } from './IdNumber.js';
import { today as now } from './dates.js';
import { Download } from './Download.js';
import { plain } from './filters.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Icon } from './signs.js';

const kinds: Record<ReportKind, string> = {
  entries: 'Ingresos',
  deliveries: 'Entregas firmadas',
  inductions: 'Inducciones y cursos',
};

/** The history of someone, of a contractor, or of everyone between two days. */
export function Reports() {
  const { data, error, reload } = useData(reportPeopleSchema, '/reports/people');
  const { data: companies } = useData(contractorsSchema, '/contractors');
  return (
    <Shell wide>
      <header className="row">
        <Back to="/ingresos" />
        <h1>Reportes</h1>
      </header>
      {data && companies ? (
        <div className="topics-list">
          <Between />
          <OnePerson people={data.people} />
          <section className="split">
            <div>
              <h2>Una empresa contratista</h2>
              <p className="muted">Sus documentos, su gente y los ingresos.</p>
            </div>
            <ul className="list">
              {companies.contractors.map(({ id, name }) => (
                <li key={id} className="line result">
                  <b className="grow">{name}</b>
                  <Download path={`contractors/${id}`} label={`Historial de ${name}`} />
                </li>
              ))}
              {companies.contractors.length === 0 && (
                <li className="line">Todavía no hay empresas contratistas.</li>
              )}
            </ul>
          </section>
        </div>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}

/** Enough to find someone. With more, it is faster to write another letter. */
const FIRST = 8;

function OnePerson({ people }: ReportPeople) {
  const [search, setSearch] = useState('');
  const wanted = plain(search.trim());
  const found = wanted
    ? people.filter((one) => plain(`${one.name} ${idNumberText(one.idNumber)}`).includes(wanted))
    : [];
  return (
    <section className="split">
      <div>
        <h2>Una persona</h2>
        <p className="muted">Su historial completo. También aparece quien ya no trabaja aquí.</p>
      </div>
      <div>
        <label className="search">
          <Icon name="search" size={20} />
          <input
            type="search"
            aria-label="Buscar"
            autoComplete="off"
            placeholder="Nombre o cédula"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </label>
        <ul className="list">
          {found.slice(0, FIRST).map(({ id, name, position, active }) => (
            <li key={id} className="line result">
              <span className="grow">
                <b>{name}</b>
                <small>{active ? position : `${position}. Ya no viene a la planta`}</small>
              </span>
              <Download path={`people/${id}`} label={`Historial de ${name}`} />
            </li>
          ))}
          {found.length > FIRST && (
            <li className="line">
              Hay {found.length}. Escribí más letras para encontrar a la persona.
            </li>
          )}
          {wanted && found.length === 0 && <li className="line">No hay nadie con ese dato.</li>}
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
