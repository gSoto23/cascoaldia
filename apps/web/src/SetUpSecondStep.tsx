import { type ReactNode, useState } from 'react';
import { renderSVG } from 'uqr';
import { auth, explain } from './access.js';
import { PasswordField, passwordOf } from './Entry.js';
import { field, Form } from './Form.js';
import { CodeField, SecondStepFrame } from './SecondStep.js';

interface Setup {
  uri: string;
  backupCodes: string[];
}

interface Props {
  /** The way out of here. */
  back: ReactNode;
  onDone: () => void;
}

/** Turns it on once a first code works. */
export function SetUpSecondStep({ back, onDone }: Props) {
  const [setup, setSetup] = useState<Setup>();
  const [verified, setVerified] = useState(false);

  if (!setup) {
    return (
      <SecondStepFrame motto="Que nadie entre solo con tu contraseña.">
        <Step number={1} />
        <h1>Protegé tu cuenta</h1>
        <p>
          Al entrar vas a usar también un código de tu celular. Ocupás una aplicación de códigos,
          como Google Authenticator o Contraseñas del iPhone.
        </p>
        <Form
          action="Empezar"
          onSubmit={async (data) => {
            const { data: result, error } = await auth.twoFactor.enable({
              password: passwordOf(data),
            });
            if (error) return explain(error);
            if (result.method === 'totp') {
              setSetup({ uri: result.totpURI, backupCodes: result.backupCodes });
            }
            return undefined;
          }}
        >
          <PasswordField label="Confirmá tu contraseña" autoComplete="current-password" />
        </Form>
        {back}
      </SecondStepFrame>
    );
  }
  if (!verified) {
    return (
      <AddAccount
        uri={setup.uri}
        back={back}
        onVerified={() => {
          setVerified(true);
        }}
      />
    );
  }
  return <BackupCodes codes={setup.backupCodes} onDone={onDone} />;
}

const Step = ({ number }: { number: number }) => <p className="step">Paso {number} de 3</p>;

interface AddAccountProps {
  uri: string;
  back: ReactNode;
  onVerified: () => void;
}

/** A computer shows the code to scan. A phone cannot scan itself: it opens the application. */
function AddAccount({ uri, back, onVerified }: AddAccountProps) {
  const [scanning, setScanning] = useState(() => matchMedia('(min-width: 960px)').matches);
  const { message, copy } = useCopy();
  const secret = new URL(uri).searchParams.get('secret') ?? '';

  return (
    <SecondStepFrame
      motto={scanning ? 'Escaneá este código.' : 'Tu celular es la segunda llave.'}
      scan={
        scanning
          ? `data:image/svg+xml,${encodeURIComponent(renderSVG(uri, { border: 3 }))}`
          : undefined
      }
    >
      <Step number={2} />
      <h1>Agregá la cuenta</h1>
      {scanning ? (
        <p>Escanealo con tu aplicación de códigos y escribí los 6 números que te da.</p>
      ) : (
        <>
          <p>Abrí tu aplicación de códigos o pegale esta clave. Después escribí los 6 números.</p>
          <code className="key">{secret.match(/.{1,4}/g)?.join(' ')}</code>
          <div className="pair">
            <a className="pill gray" href={uri}>
              Abrir mi aplicación
            </a>
            <button
              className="pill gray"
              onClick={() => {
                copy(secret);
              }}
            >
              Copiar la clave
            </button>
          </div>
          <p role="status">{message}</p>
        </>
      )}
      <Form
        action="Confirmar"
        onSubmit={async (data) => {
          const { error } = await auth.twoFactor.verifyTotp({ code: field(data, 'code') });
          if (error) return explain(error);
          // Whoever was inside with only the password goes out.
          await auth.revokeOtherSessions();
          onVerified();
          return undefined;
        }}
      >
        <CodeField />
      </Form>
      <div className="ways">
        <button
          className="link"
          onClick={() => {
            setScanning(!scanning);
          }}
        >
          {scanning ? 'No puedo escanearlo' : 'Ver el código QR'}
        </button>
        {back}
      </div>
    </SecondStepFrame>
  );
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { message, copy } = useCopy();
  const text = `Códigos de respaldo de RadarEPP. Cada uno sirve una vez.\n\n${codes.join('\n')}\n`;
  return (
    <SecondStepFrame motto="Tu entrada si perdés el celular.">
      <Step number={3} />
      <h1>Guardá estos códigos</h1>
      <p>Cada uno te deja entrar una vez. No se vuelven a mostrar.</p>
      <ul className="codes">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <div className="pair">
        <button
          className="pill gray"
          onClick={() => {
            copy(text);
          }}
        >
          Copiar
        </button>
        <a
          className="pill gray"
          download="codigos-radarepp.txt"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
        >
          Descargar
        </a>
      </div>
      <p role="status">{message}</p>
      <button className="pill main" onClick={onDone}>
        Ya los guardé
      </button>
    </SecondStepFrame>
  );
}

function useCopy() {
  const [message, setMessage] = useState('');
  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => {
        setMessage('Copiado.');
      },
      () => {
        setMessage('No se pudo copiar. Seleccioná el texto y copialo.');
      },
    );
  };
  return { message, copy };
}
