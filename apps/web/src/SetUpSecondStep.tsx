import { type ReactNode, useState } from 'react';
import { renderSVG } from 'uqr';
import { auth, explain } from './access.js';
import { Form } from './Form.js';
import { CodeField } from './SecondStep.js';
import { Screen } from './signs.js';

interface Setup {
  uri: string;
  backupCodes: string[];
}

interface Props {
  /** The way out of here, on top. */
  back: ReactNode;
  onDone: () => void;
}

/** Turns it on once a first code works. */
export function SetUpSecondStep({ back, onDone }: Props) {
  const [setup, setSetup] = useState<Setup>();
  const [verified, setVerified] = useState(false);

  if (!setup) {
    return (
      <Screen scene="lock" top={back}>
        <h1>Protegé tu cuenta</h1>
        <p>
          Además de la contraseña, vas a usar un código que cambia cada 30 segundos. Necesitás una
          aplicación de códigos en tu celular.
        </p>
        <Form
          action="Empezar"
          onSubmit={async (data) => {
            const password = data.get('password');
            const { data: result, error } = await auth.twoFactor.enable({
              password: typeof password === 'string' ? password : '',
            });
            if (error) return explain(error);
            if (result.method === 'totp') {
              setSetup({ uri: result.totpURI, backupCodes: result.backupCodes });
            }
            return undefined;
          }}
        >
          <label>
            Confirmá tu contraseña
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </Form>
      </Screen>
    );
  }

  if (!verified) {
    const secret = new URL(setup.uri).searchParams.get('secret') ?? '';
    return (
      <Screen scene="lock">
        <h1>Agregá la cuenta</h1>
        <p>Escaneá este código con tu aplicación. Si estás en el celular, abrila desde aquí.</p>
        <div className="card setup">
          <img
            alt="Código QR para tu aplicación de códigos"
            src={`data:image/svg+xml,${encodeURIComponent(renderSVG(setup.uri))}`}
          />
          <a className="pill gray" href={setup.uri}>
            Abrir mi aplicación
          </a>
          <p>
            O escribí esta clave: <code>{secret}</code>
          </p>
        </div>
        <Form
          action="Confirmar"
          onSubmit={async (data) => {
            const code = data.get('code');
            const { error } = await auth.twoFactor.verifyTotp({
              code: typeof code === 'string' ? code : '',
            });
            if (error) return explain(error);
            // Whoever was inside with only the password goes out.
            await auth.revokeOtherSessions();
            setVerified(true);
            return undefined;
          }}
        >
          <CodeField />
        </Form>
      </Screen>
    );
  }

  return (
    <Screen scene="warning">
      <h1>Guardá estos códigos</h1>
      <p>
        Si perdés el celular, cada uno te deja entrar una vez. No se vuelven a mostrar: anotalos en
        un lugar seguro.
      </p>
      <ul className="card codes">
        {setup.backupCodes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <button className="pill" onClick={onDone}>
        Ya los guardé
      </button>
    </Screen>
  );
}
