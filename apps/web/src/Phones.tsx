import { TIME_ZONE } from '@radarepp/rules';
import { PAIRING_MINUTES, pairingSchema, type Phones as List } from '@radarepp/schema';
import { useState } from 'react';
import { Link } from 'react-router';
import { explainError, send } from './api.js';
import { QrCode } from './Badge.js';
import { Confirm } from './Confirm.js';
import { field, Form } from './Form.js';
import { Back, Shell } from './Shell.js';
import { addressAt } from './base.js';

type Phone = List['phones'][number];

/** The phones of the guards, inside the settings. */
export function Phones({ data, reload }: { data: List; reload: () => Promise<unknown> }) {
  const [asking, setAsking] = useState<Phone>();
  const [message, setMessage] = useState('');

  async function disconnect(phone: Phone) {
    try {
      await send(`/gate-phones/${phone.id}`, undefined, 'DELETE');
      setMessage(`${phone.name} quedó desconectado.`);
    } catch (problem) {
      setMessage(explainError(problem));
    }
    setAsking(undefined);
    await reload();
  }

  return (
    <section>
      <div className="row spread">
        <h2>Celulares de portería</h2>
        <Link className="pill main" to="/ajustes/porteria/nuevo">
          Conectar
        </Link>
      </div>
      <p className="muted">Con un celular, el guarda escanea el carné y ve quién pasa.</p>
      <ul className="list">
        {data.phones.map((phone) => (
          <li key={phone.id} className="line">
            <span className="grow">
              <b>{phone.name}</b>
              <small>
                {phone.connected && phone.lastSeenAt
                  ? `Última señal: ${moment(phone.lastSeenAt)}`
                  : 'Falta escanear su código'}
              </small>
            </span>
            <button
              className="link"
              aria-label={`Desconectar ${phone.name}`}
              onClick={() => {
                setMessage('');
                setAsking(phone);
              }}
            >
              Desconectar
            </button>
          </li>
        ))}
        {data.phones.length === 0 && <li className="line">Todavía no hay ninguno.</li>}
      </ul>
      {asking && (
        <Confirm
          question={`${asking.name} deja de servir. La lista se borra del celular cuando tenga señal, y se pierde lo que no haya enviado.`}
          action="Desconectar el celular"
          onConfirm={() => disconnect(asking)}
          onCancel={() => {
            setAsking(undefined);
          }}
        />
      )}
      <p role="status">{message}</p>
    </section>
  );
}

const moment = (value: string) =>
  new Intl.DateTimeFormat('es-CR', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(new Date(value));

/** The code appears only once, so it lives here until the manager leaves. */
export function ConnectPhone() {
  const [address, setAddress] = useState('');
  const [message, setMessage] = useState('');

  return (
    <Shell>
      <Back to="/ajustes/porteria" />
      <h1>Conectar un celular</h1>
      {address ? (
        <>
          <p>
            Escaneá este código con la cámara del celular del guarda. Sirve {PAIRING_MINUTES}{' '}
            minutos y una sola vez.
          </p>
          <div className="pairing">
            <QrCode code={address} alt="Código para conectar el celular" />
          </div>
          <p>
            Después, en ese celular, agregá la página a la pantalla de inicio. En iPhone, hacelo
            primero y escaneá el código desde la aplicación agregada.
          </p>
          <button
            className="pill gray"
            onClick={() => {
              navigator.clipboard.writeText(address).then(
                () => {
                  setMessage('Copiado. Abrilo solo en ese celular.');
                },
                () => {
                  setMessage('No se pudo copiar.');
                },
              );
            }}
          >
            Copiar el enlace
          </button>
          <p role="status">{message}</p>
          <Link className="pill main" to="/ajustes/porteria">
            Listo
          </Link>
        </>
      ) : (
        <Form
          action="Crear el código"
          onSubmit={async (data) => {
            try {
              const response = await send('/gate-phones', { name: field(data, 'name') });
              const { token } = pairingSchema.parse(await response.json());
              setAddress(addressAt(`/porteria#${token}`));
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            Nombre del puesto de control
            <input name="name" required minLength={2} maxLength={60} autoComplete="off" />
            <small>Por ejemplo: Portería principal.</small>
          </label>
        </Form>
      )}
    </Shell>
  );
}
