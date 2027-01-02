import { type Device, devicesSchema } from '@radarepp/schema';
import { type CSSProperties, Fragment, useState } from 'react';
import { useSearchParams } from 'react-router';
import { explainError, send, useData, useRepeated } from './api.js';
import { Banner } from './Banner.js';
import { Confirm } from './Confirm.js';
import { moment } from './dates.js';
import { Search } from './filters.js';
import { Waiting } from './Shell.js';
import { Sign } from './signs.js';

const path = '/administration/devices';
/** As often as they say how they are. */
const REFRESH = 60_000;

export const isStation = ({ kind }: Device) => kind === 'station';
export const isWrong = ({ status }: Device) => status === 'stopped' || status === 'failing';

const views = {
  '': ['Todos', () => true],
  problemas: ['Con problemas', isWrong],
  estaciones: ['Estaciones', isStation],
  celulares: ['Celulares', (device: Device) => !isStation(device)],
} as const satisfies Record<string, [string, (device: Device) => boolean]>;
const isView = (key: string): key is keyof typeof views => key in views;

export const useDevices = () => useData(devicesSchema, path);

const signs = {
  stopped: { tone: 'stop', show: 'cross', label: 'No responde' },
  failing: { tone: 'warn', show: 'exclamation', label: 'Necesita atención' },
  working: { tone: 'go', show: 'check', label: 'Funciona' },
} as const;
const tones = { stopped: 'bad', failing: '', working: 'good', quiet: '' };

/** What someone has to do something about, or that everything is fine. */
function stateOf({ status, camera, model, waiting }: Device): string {
  const problems = [
    status === 'stopped' && 'No responde',
    status === 'failing' && camera === false && 'La cámara no abre',
    status === 'failing' && model === null && 'No revisa el equipo',
    waiting > 0 && `${waiting} ${waiting === 1 ? 'ingreso' : 'ingresos'} sin enviar`,
  ].filter((text) => text !== false);
  return problems.join('. ') || (status === 'quiet' ? 'Sin señal' : 'Funciona');
}

const versionOf = ({ version }: Device) =>
  version ? (version === VERSION ? 'Al día' : 'Anterior') : '–';
const kindOf = (device: Device) => (isStation(device) ? 'Estación' : 'Celular');

const ORDER: Device['status'][] = ['stopped', 'failing', 'working', 'quiet'];
const columns = ['Tipo', 'Última señal', 'Versión', 'Modelo'];

interface TableProps {
  devices: Device[];
  /** Says of which account each one is. */
  named?: boolean;
  empty: string;
  reload: () => Promise<void>;
}

/** What needs someone goes first. */
export function DeviceTable({ devices, named, empty, reload }: TableProps) {
  const [asking, setAsking] = useState<string>();
  const [message, setMessage] = useState('');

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

  const sorted = devices.toSorted(
    (a, b) =>
      ORDER.indexOf(a.status) - ORDER.indexOf(b.status) ||
      a.company.localeCompare(b.company, 'es') ||
      a.name.localeCompare(b.name, 'es'),
  );
  return (
    <>
      <p role="status">{message}</p>
      <div className="table devices">
        <ul style={{ '--columns': columns.length } as CSSProperties}>
          {sorted.length > 0 && (
            <li className="line heads" aria-hidden="true">
              <span />
              {columns.map((name) => (
                <small key={name}>{name}</small>
              ))}
              <span />
              <span />
            </li>
          )}
          {sorted.map((device) => (
            <Fragment key={device.id}>
              <li className="line">
                <span className="grow">
                  <b>{device.name}</b>
                  {named && <small>{device.company}</small>}
                  <small className="phone-only">
                    {kindOf(device)}, {moment(device.lastSeenAt)}
                  </small>
                </span>
                <span className="cell">{kindOf(device)}</span>
                <span className="cell">{moment(device.lastSeenAt)}</span>
                <span className="cell">{versionOf(device)}</span>
                <span className="cell">{device.model?.replace('.onnx', '') ?? '–'}</span>
                {device.status === 'quiet' ? (
                  <span className="quiet phone-only" />
                ) : (
                  <Sign size={34} {...signs[device.status]} />
                )}
                <b className={`summary ${tones[device.status]}`}>{stateOf(device)}</b>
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
              </li>
              {asking === device.id && (
                <li className="asking">
                  <Confirm
                    question={`${device.name}, de ${device.company}, deja de servir. La lista se borra cuando tenga señal, y se pierde lo que no haya enviado. Para usarlo otra vez hay que conectarlo con un código nuevo.`}
                    action="Desconectar"
                    onConfirm={() => disconnect(device)}
                    onCancel={() => {
                      setAsking(undefined);
                    }}
                  />
                </li>
              )}
            </Fragment>
          ))}
          {sorted.length === 0 && <li className="nobody">{empty}</li>}
        </ul>
      </div>
    </>
  );
}

/** The phones and stations of every account. What they scan is seen inside of each account. */
export function Devices() {
  const { data, error, reload } = useDevices();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  useRepeated(reload, REFRESH);

  const asked = params.get('ver') ?? '';
  const view = isView(asked) ? asked : '';
  const wanted = search.trim().toLocaleLowerCase('es');
  const wrong = data?.devices.filter(isWrong).length ?? 0;
  return (
    <>
      <Banner title="Estaciones" drawing="entries">
        {data && (wrong > 0 ? `${wrong} con problemas` : 'Y celulares de portería')}
      </Banner>
      {!data ? (
        <Waiting error={error} onRetry={reload} />
      ) : (
        <>
          <div className="chips slide" role="group" aria-label="Cuáles">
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
          <DeviceTable
            named
            devices={data.devices
              .filter(views[view][1])
              .filter(({ company, name }) =>
                `${company} ${name}`.toLocaleLowerCase('es').includes(wanted),
              )}
            empty={data.devices.length === 0 ? 'Todavía no hay ninguno.' : 'No hay ninguno así.'}
            reload={reload}
          />
          <p className="muted">
            Cada uno avisa cómo está cada minuto. Si una estación pasa 15 minutos sin señal a una
            hora en que se usa, te llega un correo.
          </p>
        </>
      )}
    </>
  );
}
