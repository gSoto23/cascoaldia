import { type Entries as Log, entriesSchema, reasonText } from '@radarepp/schema';
import { Link, useSearchParams } from 'react-router';
import { useData } from './api.js';
import { Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

type Entry = Log['entries'][number];

const chips = {
  '': ['Todos', () => true],
  si: ['Pasaron', (entry: Entry) => entry.passed],
  no: ['No pasaron', (entry: Entry) => !entry.passed],
} as const satisfies Record<string, [string, (entry: Entry) => boolean]>;

const isKey = (key: string): key is keyof typeof chips => key in chips;

/** What the guards scanned in one day. The day and the filter live in the address. */
export function Entries() {
  const [params, setParams] = useSearchParams();
  const day = params.get('dia') ?? '';
  const asked = params.get('ver') ?? '';
  const chosen = isKey(asked) ? asked : '';
  const { data, error, reload } = useData(
    entriesSchema,
    `/entries${/^\d{4}-\d\d-\d\d$/.test(day) ? `?day=${day}` : ''}`,
  );

  const choose = (key: 'dia' | 'ver', value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const shown = data?.entries.filter(chips[chosen][1]) ?? [];

  return (
    <Shell wide>
      <div className="row spread">
        <h1>Ingresos</h1>
        <Link className="pill gray small" to="/reportes">
          Reportes
        </Link>
      </div>
      {data ? (
        <>
          <div className="log">
            <input
              type="date"
              aria-label="Día"
              value={data.day}
              max={data.today}
              onChange={(event) => {
                choose('dia', event.target.value);
              }}
            />
            <div className="chips" role="group" aria-label="Filtrar">
              {(Object.keys(chips) as (keyof typeof chips)[]).map((key) => (
                <button
                  key={key}
                  aria-pressed={key === chosen}
                  onClick={() => {
                    choose('ver', key);
                  }}
                >
                  {chips[key][0]} {data.entries.filter(chips[key][1]).length}
                </button>
              ))}
            </div>
          </div>
          <ul className="list entries">
            {shown.map((entry) => (
              <li key={entry.id} className="line">
                <time dateTime={entry.scannedAt}>{hour(entry.scannedAt)}</time>
                <Sign
                  tone={entry.passed ? 'go' : 'stop'}
                  show={entry.passed ? 'check' : 'cross'}
                  size={34}
                  label={entry.passed ? 'Pasó' : 'No pasó'}
                />
                <span className="grow">
                  {entry.person ? (
                    <Link to={`/personal/${entry.person.id}`}>
                      <b>{entry.person.name}</b>
                    </Link>
                  ) : (
                    <b>Carné desconocido</b>
                  )}
                  {entry.reasons.map((reason) => (
                    <small key={reasonText(reason)} className={entry.passed ? '' : 'bad'}>
                      {reasonText(reason)}
                    </small>
                  ))}
                  <small>
                    {entry.phone}
                    {entry.oldList && ', con una lista de más de un día'}
                    {entry.passed && entry.oldList && '. El encargado dijo que pasara'}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          {shown.length === 0 && (
            <p className="muted">
              {data.entries.length > 0 ? 'Ninguno con ese filtro.' : 'No hay ingresos ese día.'}{' '}
              <Link to="/ajustes/porteria">Conectar un celular de portería</Link>
            </p>
          )}
        </>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}

const hour = (moment: string) =>
  new Intl.DateTimeFormat('es-CR', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Costa_Rica',
  }).format(new Date(moment));
