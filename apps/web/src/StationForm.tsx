import {
  type Check,
  checkSchema,
  type Seen,
  STATION_SEES,
  stationSettingsSchema,
  type StationState,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link } from 'react-router';
import { explainError, send } from './api.js';
import { field, Form } from './Form.js';
import { Sign } from './signs.js';

const names: Record<Seen, string> = { helmet: 'Casco', vest: 'Chaleco' };
const actions: Record<Check, string> = {
  off: 'No revisar',
  warn: 'Pasa, y me avisan',
  block: 'No pasa',
};

/** What the camera of the stations checks, inside the settings. */
export function StationForm(props: { settings: StationState; reload: () => Promise<unknown> }) {
  const { settings, reload } = props;
  const [message, setMessage] = useState('');
  return (
    <section>
      <h2>Estación RADAR</h2>
      <p className="muted">
        La persona escanea su carné y la cámara revisa que traiga el equipo de su puesto.
      </p>
      <Form
        action="Guardar"
        onSubmit={async (data) => {
          setMessage('');
          try {
            const input = stationSettingsSchema.parse({
              face: data.has('face'),
              checks: Object.fromEntries(STATION_SEES.map((item) => [item, field(data, item)])),
            });
            await send('/station-settings', input, 'PUT');
            await reload();
            setMessage('Guardado. Las estaciones lo usan en unos minutos.');
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <h3>Si la cámara no ve el equipo</h3>
        {STATION_SEES.map((item) => (
          <fieldset key={item} className="check">
            <legend>
              <Sign tone="do" show={item} size={34} /> {names[item]}
            </legend>
            {checkSchema.options.map((action) => (
              <label key={action}>
                <input
                  type="radio"
                  name={item}
                  value={action}
                  defaultChecked={action === settings.checks[item]}
                />
                {actions[action]}
              </label>
            ))}
          </fieldset>
        ))}
        <small>
          Por ahora la cámara reconoce solo casco y chaleco. El resto lo revisa el guarda.
        </small>
        <label className="line">
          <span className="grow">
            Confirmar la cara
            <small>
              {settings.faceReady
                ? 'Compara a la persona con la foto de su carné, solo si lo aceptó en su perfil. Usa Amazon y necesita internet.'
                : 'Todavía no está disponible.'}
            </small>
          </span>
          <input
            name="face"
            type="checkbox"
            defaultChecked={settings.face && settings.faceReady}
            disabled={!settings.faceReady}
          />
        </label>
      </Form>
      <p role="status">{message}</p>
      <h3>Conectar una estación</h3>
      <p className="muted">
        Creá un código, abrí <b>/estacion</b> en la dirección de tu cuenta desde la estación, y
        escaneá ese código.
      </p>
      <Link className="pill gray small" to="/ajustes/porteria/nuevo">
        Crear el código
      </Link>
      <h3>Sin internet en la entrada</h3>
      <p className="muted">
        Conectá la estación al wifi de un celular que comparta sus datos. Si se cae la señal, sigue
        trabajando con la última lista, y el guarda confirma la cara.
      </p>
    </section>
  );
}
