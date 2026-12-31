import { TIME_ZONE } from '@radarepp/rules';
import { entriesSchema, passedWithAlert, reasonText } from '@radarepp/schema';
import { Link, useSearchParams } from 'react-router';
import { useData } from './api.js';
import { Banner } from './Banner.js';
import { addDays, longDay } from './dates.js';
import { Pager } from './Pager.js';
import { Shell, Waiting } from './Shell.js';
import { Icon, Sign } from './signs.js';

const chips = {
  '': ['Todos', undefined],
  si: ['Pasaron', 'passed'],
  no: ['No pasaron', 'stopped'],
} as const;

const isKey = (key: string): key is keyof typeof chips => key in chips;

/** What the guards scanned in one day. The day and the filter live in the address. */
export function Entries() {
  const [params, setParams] = useSearchParams();
  const day = params.get('dia') ?? '';
  const asked = params.get('ver') ?? '';
  const chosen = isKey(asked) ? asked : '';
  const query = new URLSearchParams({
    ...(/^\d{4}-\d\d-\d\d$/.test(day) && { day }),
    ...(chosen && { result: chips[chosen][1] }),
    page: String(Math.max(1, Math.trunc(Number(params.get('pagina'))) || 1)),
  });
  const { data, error, reload } = useData(entriesSchema, `/entries?${query}`);

  const choose = (key: 'dia' | 'ver' | 'pagina', value: string) => {
    const next = new URLSearchParams(params);
    next.delete('pagina');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const shown = data?.entries ?? [];
  const all = data ? data.passed + data.stopped : 0;
  const count = (key: keyof typeof chips) => {
    const result = chips[key][1];
    return data && result ? data[result] : all;
  };

  return (
    <Shell wide>
      <Banner
        title="Ingresos"
        drawing="entries"
        action={
          <Link className="pill small" to="/reportes">
            Reportes
          </Link>
        }
      >
        {data &&
          (data.day === data.today ? `Hoy, ${longDay(data.day).toLowerCase()}` : longDay(data.day))}
      </Banner>
      {data ? (
        <>
          <div className="log">
            <div className="day">
              <button
                className="round"
                aria-label="Día anterior"
                onClick={() => {
                  choose('dia', addDays(data.day, -1));
                }}
              >
                <Icon name="back" />
              </button>
              <input
                type="date"
                aria-label="Día"
                value={data.day}
                max={data.today}
                onChange={(event) => {
                  choose('dia', event.target.value);
                }}
              />
              <button
                className="round next"
                aria-label="Día siguiente"
                disabled={data.day >= data.today}
                onClick={() => {
                  choose('dia', addDays(data.day, 1));
                }}
              >
                <Icon name="back" />
              </button>
            </div>
            <div className="chips" role="group" aria-label="Filtrar">
              {(Object.keys(chips) as (keyof typeof chips)[]).map((key) => (
                <button
                  key={key}
                  aria-pressed={key === chosen}
                  onClick={() => {
                    choose('ver', key);
                  }}
                >
                  {chips[key][0]} {count(key)}
                </button>
              ))}
            </div>
          </div>
          {shown.length > 0 && (
            <ul className="list entries">
              <li className="heads" aria-hidden="true">
                <small>Hora</small>
                <small>Persona</small>
                <small>Por qué</small>
                <small>Celular</small>
              </li>
              {shown.map((entry) => (
                <li key={entry.id}>
                  <time dateTime={entry.scannedAt}>{hour(entry.scannedAt)}</time>
                  <Sign
                    tone={entry.passed ? (passedWithAlert(entry) ? 'warn' : 'go') : 'stop'}
                    show={
                      entry.passed ? (passedWithAlert(entry) ? 'exclamation' : 'check') : 'cross'
                    }
                    size={34}
                    label={
                      entry.passed
                        ? passedWithAlert(entry)
                          ? 'Pasó con aviso'
                          : 'Pasó'
                        : 'No pasó'
                    }
                  />
                  {entry.person ? (
                    <Link className="scanned" to={`/personal/${entry.person.id}`}>
                      {entry.person.name}
                    </Link>
                  ) : (
                    <b className="scanned">Carné desconocido</b>
                  )}
                  <span className="why">
                    {entry.reasons.map((reason) => (
                      <small key={reasonText(reason)} className={entry.passed ? '' : 'bad'}>
                        {reasonText(reason)}
                      </small>
                    ))}
                    {entry.late && <small>Se registró más de un día después</small>}
                    {entry.oldList && (
                      <small>
                        Con una lista de más de un día
                        {entry.passed && '. El administrador dijo que pasara'}
                      </small>
                    )}
                  </span>
                  <small className="where">{entry.phone}</small>
                </li>
              ))}
            </ul>
          )}
          <Pager
            page={data.page}
            found={count(chosen)}
            onChange={(page) => {
              choose('pagina', page > 1 ? String(page) : '');
            }}
          />
          {shown.length === 0 &&
            (all > 0 ? (
              <p className="nobody">Ninguno con ese filtro.</p>
            ) : (
              <div className="empty">
                <Sign tone="do" show="barrier" size={88} />
                <h2>
                  {data.day === data.today ? 'Hoy no ha entrado nadie' : 'Ese día no entró nadie'}
                </h2>
                <p className="muted">
                  Cuando el guarda escanea un carné, aquí sale quién fue, a qué hora y si pasó.
                </p>
                <Link className="pill gray small" to="/ajustes/porteria">
                  Ver los celulares de portería
                </Link>
              </div>
            ))}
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
    timeZone: TIME_ZONE,
  }).format(new Date(moment));
