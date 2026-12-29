import { useState } from 'react';
import { auth, explain } from './access.js';
import { field, Form } from './Form.js';
import { Screen } from './signs.js';

interface Props {
  onDone: () => void;
  onRestart: () => void;
}

export function SecondStep({ onDone, onRestart }: Props) {
  const [backup, setBackup] = useState(false);

  return (
    <Screen scene="lock">
      <h1>Segundo paso</h1>
      <p>
        {backup
          ? 'Escribí uno de los códigos de respaldo que guardaste. Cada uno sirve una vez.'
          : 'Abrí tu aplicación de códigos y escribí los 6 números de Casco al Día.'}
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
            <input name="code" autoComplete="off" autoCapitalize="none" required />
          </label>
        ) : (
          <CodeField />
        )}
      </Form>
      <button
        className="link"
        onClick={() => {
          setBackup(!backup);
        }}
      >
        {backup
          ? 'Usar la aplicación de códigos'
          : 'No tengo mi celular: usar un código de respaldo'}
      </button>
      <button className="link" onClick={onRestart}>
        Volver a empezar
      </button>
    </Screen>
  );
}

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
        required
      />
    </label>
  );
}
