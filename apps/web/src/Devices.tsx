import { type Device, devicesSchema } from '@radarepp/schema';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { explainError, send, useData, useRepeated } from './api.js';
import { Confirm } from './Confirm.js';
import { moment } from './dates.js';
import { Search } from './filters.js';
import { Waiting } from './Shell.js';
import { Sign } from './signs.js';

const path = '/administration/devices';
/** As often as they say how they are. */
const REFRESH = 60_000;

const isStation = ({ kind }: Device) => kind === 'station';
const isWrong = ({ status }: Device) => status === 'stopped' || status === 'failing';

const views = {
  '': ['Todos', () => true],
  problemas: ['Con problemas', isWrong],
  estaciones: ['Estaciones', isStation],
  celulares: ['Celulares', (device: Device) => !isStation(device)],
} as const satisfies Record<string, [string, (device: Device) => boolean]>;
const isView = (key: string): key is keyof typeof views => key in views;

const signs = {
  stopped: { tone: 'stop', show: 'cross', label: 'No responde' },
  failing: { tone: 'warn', show: 'exclamation', label: 'Necesita atención' },
  working: { tone: 'go', show: 'check', label: 'Funciona' },
} as const;

/** What someone has to do something about. */
function problems({ status, camera, model, waiting }: Device): string[] {
  return [
    status === 'stopped' && 'No responde, y a esta hora se usa.',
    status === 'failing' && camera === false && 'La cámara no abre.',
    status === 'failing' && model === null && 'El programa que revisa el equipo no responde.',
    waiting > 0 && `Tiene ${waiting} ${waiting === 1 ? 'ingreso' : 'ingresos'} sin enviar.`,
  ].filter((text) => text !== false);
}

function about({ kind, version, model }: Device): string {
  const page = version && (version === VERSION ? 'versión al día' : 'versión anterior');
  return [kind === 'station' ? 'Estación' : 'Celular', page, model && `modelo ${model}`]
    .filter(Boolean)
    .join(', ');
}

const ORDER: Device['status'][] = ['stopped', 'failing', 'working', 'quiet'];

/** The phones and stations of every account. What they scan is seen inside of each account. */
export function Devices() {
  const { data, error, reload } = useData(devicesSchema, path);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [asking, setAsking] = useState<string>();
  const [message, setMessage] = useState('');
  useRepeated(reload, REFRESH);

  const asked = params.get('ver') ?? '';
  const view = isView(asked) ? asked : '';
  if (!data) {
    return (
      <>
        <h1>Estaciones y celulares</h1>
        <Waiting error={error} onRetry={reload} />
      </>
    );
  }

  const wanted = search.trim().toLocaleLowerCase('es');
  const shown = data.devices
    .filter(views[view][1])
    .filter(({ company, name }) => `${company} ${name}`.toLocaleLowerCase('es').includes(wanted))
    .sort(
      (a, b) =>
        ORDER.indexOf(a.status) - ORDER.indexOf(b.status) ||
        a.company.localeCompare(b.company, 'es') ||
        a.name.localeCompare(b.name, 'es'),
    );

  async function disconnect({ companyId, id, company, name }: Device) {
    setAsking(undefined);
    try {
      await send(`${path}/${companyId}/${id}`, undefined, 'DELETE');
      setMessage(`${name}, de ${company}, quedó sin conexión.`);
    } catch (problem) {
      setMessage(explainError(problem));
    }
    await reload();
  }

  return (
    <>
      <h1>Estaciones y celulares</h1>
      <div className="chips" role="group" aria-label="Cuáles">
        {Object.entries(views).map(([key, [name, is]]) => (
          <button
            key={key}
            aria-pressed={key === view}
            onClick={() => {
              setParams(key ? { ver: key } : {}, { replace: true });
            }}
          >
            {name} {data.devices.filter(is).length}
          </button>
        ))}
      </div>
      <Search value={search} onChange={setSearch} placeholder="Cuenta o nombre" />
      <p role="status">{message}</p>
      <ul className="list">
        {shown.map((device) => (
          <li key={device.id}>
            <div className="line">
              {device.status === 'quiet' ? (
                <span className="quiet" role="img" aria-label="Sin señal" />
              ) : (
                <Sign size={34} {...signs[device.status]} />
              )}
              <span className="grow">
                <b>{device.name}</b>
                <small>{device.company}</small>
                {problems(device).map((text) => (
                  <small key={text} className={device.status === 'stopped' ? 'bad' : 'alert'}>
                    {text}
                  </small>
                ))}
                <small>{about(device)}</small>
                <small>Última señal: {moment(device.lastSeenAt)}</small>
              </span>
              <button
                className="link"
                aria-label={`Desconectar ${device.name}, de ${device.company}`}
                onClick={() => {
                  setMessage('');
                  setAsking(device.id);
                }}
              >
                Desconectar
              </button>
            </div>
            {asking === device.id && (
              <Confirm
                question={`${device.name}, de ${device.company}, deja de servir. La lista se borra cuando tenga señal, y se pierde lo que no haya enviado. Para usarlo otra vez hay que conectarlo con un código nuevo.`}
                action="Desconectar"
                onConfirm={() => disconnect(device)}
                onCancel={() => {
                  setAsking(undefined);
                }}
              />
            )}
          </li>
        ))}
        {shown.length === 0 && (
          <li className="line muted">
            {data.devices.length === 0
              ? 'Todavía no hay ninguno conectado.'
              : 'No hay ninguno así.'}
          </li>
        )}
      </ul>
      <p className="muted">
        Cada uno avisa cómo está cada minuto. Si una estación pasa 15 minutos sin señal a una hora
        en que se usa, te llega un correo.
      </p>
    </>
  );
}
