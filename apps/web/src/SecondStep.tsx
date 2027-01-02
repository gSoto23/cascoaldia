import { type ReactNode, useState } from 'react';
import { auth, explain } from './access.js';
import { Footer } from './Footer.js';
import { field, Form } from './Form.js';
import { Logo } from './Logo.js';
import { Icon } from './signs.js';

interface FrameProps {
  motto: string;
  /** The address of a picture to scan, in the place of the padlock. */
  scan?: string | undefined;
  children: ReactNode;
}

/** The entrance again, with a padlock. It fits in the screen too. */
export function SecondStepFrame({ motto, scan, children }: FrameProps) {
  return (
    <div className="entrance">
      <section className={`pitch guard ${scan ? 'scan' : ''}`}>
        <Logo />
        <p className="motto">{motto}</p>
        {scan ? (
          <img alt="Código QR para tu aplicación de códigos" src={scan} />
        ) : (
          <Icon name="lock" />
        )}
      </section>
      <div className="side">
        <main className="access">{children}</main>
        <Footer />
      </div>
    </div>
  );
}

interface Props {
  onDone: () => void;
  onRestart: () => void;
}

export function SecondStep({ onDone, onRestart }: Props) {
  const [backup, setBackup] = useState(false);

  return (
    <SecondStepFrame motto="Un paso más y estás adentro.">
      <h1>Segundo paso</h1>
      <p>
        {backup
          ? 'Escribí uno de los códigos de respaldo que guardaste. Cada uno sirve una vez.'
          : 'Abrí tu aplicación de códigos y escribí los 6 números de RadarEPP.'}
      </p>
      <Form
        key={String(backup)}
        action="Entrar"
        onSubmit={async (data) => {
          const code = field(data, 'code');
          const { error } = backup
            ? await auth.twoFactor.verifyBackupCode({ code })
            : await auth.twoFactor.verifyTotp({ code });
          if (error) return explain(error);
          onDone();
          return undefined;
        }}
      >
        {backup ? (
          <label>
            Código de respaldo
            <input name="code" autoComplete="off" autoCapitalize="none" autoFocus required />
          </label>
        ) : (
          <CodeField />
        )}
      </Form>
      <div className="ways">
        <button
          className="link"
          onClick={() => {
            setBackup(!backup);
          }}
        >
          {backup ? 'Usar la aplicación' : 'No tengo mi celular'}
        </button>
        <button className="link" onClick={onRestart}>
          Entrar con otro correo
        </button>
      </div>
    </SecondStepFrame>
  );
}

/** Sends the form by itself with the last number. */
export function CodeField() {
  return (
    <label>
      Código de 6 números
      <input
        className="code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        title="6 números"
        autoFocus
        required
        onChange={({ currentTarget }) => {
          if (/^\d{6}$/.test(currentTarget.value)) currentTarget.form?.requestSubmit();
        }}
      />
    </label>
  );
}
