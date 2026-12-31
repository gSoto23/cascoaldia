import {
  type Catalog,
  type Check,
  checkSchema,
  isSeen,
  type Picture,
  pictureSchema,
  type StationSettings,
  type StationState,
  TRAINING_DAYS,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link } from 'react-router';
import { explainError, send } from './api.js';
import { pictureNames } from './pictures.js';
import { Sign } from './signs.js';

const actions: Record<Check, string> = {
  warn: 'Si falta, me avisan',
  block: 'Si falta, no pasa',
};

/** One kind of equipment, with what the plant calls it and who has to wear it. */
interface Kind {
  picture: Picture;
  name: string;
  /** Names of the equipment, when they say more than the kind. */
  items: string;
  positions: number;
}

function kindsOf({ equipment, positions }: Catalog): Kind[] {
  return pictureSchema.options.map((picture) => {
    const items = equipment.filter((item) => item.picture === picture);
    const names = items.map((item) => item.name);
    const name = picture === 'other' ? 'Otro equipo' : pictureNames[picture];
    return {
      picture,
      name,
      items: names.join() === name ? '' : names.join(', '),
      positions: positions.filter(({ equipmentIds }) =>
        items.some(({ id }) => equipmentIds.includes(id)),
      ).length,
    };
  });
}

const askedOf = (positions: number) =>
  positions === 1 ? 'Lo pide 1 puesto' : `Lo piden ${positions} puestos`;

interface Props {
  settings: StationState;
  catalog: Catalog;
  reload: () => Promise<unknown>;
}

/** What the stations check, inside the settings. Each change is saved right away. */
export function StationForm({ settings, catalog, reload }: Props) {
  const { face, faceReady, checks, training, pictures } = settings;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const kinds = kindsOf(catalog);
  const checked = kinds.filter(({ picture }) => checks[picture]);
  const others = kinds.filter(({ picture }) => !checks[picture]);
  const ready = others.filter(({ positions }) => positions > 0);

  async function save(change: Partial<StationSettings>, done: string) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await send('/station-settings', { face, checks, training, ...change }, 'PUT');
      await reload();
      setMessage(`${done} Las estaciones lo usan en unos minutos.`);
    } catch (problem) {
      setError(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  const choose = (picture: Picture, check: Check | undefined, done: string) =>
    save({ checks: { ...checks, [picture]: check } }, done);

  return (
    <section className="station-settings">
      <h2>Estación RADAR</h2>
      <p className="muted">
        La persona escanea su carné y la estación revisa el equipo que pide su puesto.
      </p>

      <h3>Qué revisa</h3>
      <ul className="list" aria-label="Lo que revisa">
        {checked.map(({ picture, name, items, positions }) => (
          <li key={picture} className="line">
            <Sign tone="do" show={picture} size={46} />
            <span className="grow">
              <b>{name}</b>
              {items && <small>{items}</small>}
              <small>
                <How picture={picture} />
              </small>
              {positions === 0 && (
                <small className="bad">Ningún puesto lo pide: no se revisa</small>
              )}
            </span>
            <span className="choice">
              <select
                aria-label={`Si falta: ${name.toLowerCase()}`}
                value={checks[picture]}
                disabled={busy}
                onChange={(event) =>
                  void choose(picture, checkSchema.parse(event.target.value), 'Guardado.')
                }
              >
                {checkSchema.options.map((check) => (
                  <option key={check} value={check}>
                    {actions[check]}
                  </option>
                ))}
              </select>
              <button
                className="link"
                aria-label={`Quitar ${name.toLowerCase()}`}
                disabled={busy}
                onClick={() =>
                  void choose(picture, undefined, `Ya no revisa: ${name.toLowerCase()}.`)
                }
              >
                Quitar
              </button>
            </span>
          </li>
        ))}
        {checked.length === 0 && (
          <li className="line bad">No revisa ningún equipo. Solo la inducción y las entregas.</li>
        )}
        <li>
          <label className="line">
            <Sign tone="do" show="person" size={46} />
            <span className="grow">
              <b>La cara</b>
              <small>
                {faceReady
                  ? 'La compara con la foto del carné, solo de quien lo aceptó en su perfil. Usa Amazon y necesita internet. Si no coincide, no pasa hasta que alguien revise.'
                  : 'Todavía no está disponible.'}
              </small>
            </span>
            <input
              type="checkbox"
              aria-label="Confirmar la cara"
              checked={face && faceReady}
              disabled={busy || !faceReady}
              onChange={(event) => void save({ face: event.target.checked }, 'Guardado.')}
            />
          </label>
        </li>
      </ul>
      <p role="status">{message}</p>
      <p className="error" role="alert">
        {error}
      </p>

      <h3>También puede revisar</h3>
      <ul className="list" aria-label="Para agregar">
        {ready.map(({ picture, name, items, positions }) => (
          <li key={picture} className="line">
            <Sign tone="do" show={picture} size={46} />
            <span className="grow">
              <b>{name}</b>
              {items && <small>{items}</small>}
              <small>
                <How picture={picture} />. {askedOf(positions)}
              </small>
            </span>
            <button
              className="pill gray small"
              aria-label={`Agregar ${name.toLowerCase()}`}
              disabled={busy}
              onClick={() => void choose(picture, 'warn', `Agregado: ${name.toLowerCase()}.`)}
            >
              Agregar
            </button>
          </li>
        ))}
        {ready.length === 0 && (
          <li className="line">Nada más: ya revisa todo el equipo de tus puestos.</li>
        )}
      </ul>
      <p className="muted">
        ¿Falta algo? Creá el equipo en <Link to="/ajustes/equipo">Equipo de protección</Link> y
        marcalo en los <Link to="/ajustes/puestos">puestos</Link> que lo usan.
      </p>

      <h3>Para que la estación aprenda</h3>
      <ul className="list">
        <li>
          <label className="line">
            <Sign tone="do" show="person" size={46} />
            <span className="grow">
              <b>Guardar las fotos dudosas</b>
              <small>
                Solo cuando la cámara dudó o se equivocó, y solo de quien aceptó los términos. En la
                foto se ve la cara. RadarEPP las usa para mejorar la estación y se borran a los{' '}
                {TRAINING_DAYS} días.
              </small>
              <small>
                {pictures === 0
                  ? 'No hay ninguna guardada.'
                  : `Hay ${pictures} ${pictures === 1 ? 'guardada' : 'guardadas'}.`}
              </small>
            </span>
            <input
              type="checkbox"
              aria-label="Guardar las fotos dudosas"
              checked={training}
              disabled={busy}
              onChange={(event) => void save({ training: event.target.checked }, 'Guardado.')}
            />
          </label>
        </li>
      </ul>

      <h3>Conectar una estación</h3>
      <ol className="how-to">
        <li>Creá un código.</li>
        <li>
          En la estación, abrí la dirección de tu cuenta con <b>/estacion</b> al final.
        </li>
        <li>Escaneá el código con la estación.</li>
      </ol>
      <Link className="pill gray small" to="/ajustes/porteria/nuevo">
        Crear el código
      </Link>

      <h3>Si no hay internet</h3>
      <p className="muted">
        La estación sigue con la última lista, hasta por 24 horas. La cara no se puede confirmar:
        esas personas pasan con el celular de portería. También podés conectarla al wifi de un
        celular que comparta sus datos.
      </p>
    </section>
  );
}

/** The camera does not recognize everything, and the manager has to know it. */
const How = ({ picture }: { picture: Picture }) =>
  isSeen(picture) ? 'Lo ve la cámara' : 'Lo confirma la persona en la pantalla';
