import { useState } from 'react';
import { auth, explain } from './access.js';
import { Entry, PasswordField, passwordOf } from './Entry.js';
import { field, Form } from './Form.js';
import { base } from './base.js';

/** Asks for the link. The answer is the same when nobody has that email. */
export function Recover({ onBack }: { onBack: () => void }) {
  const [sentTo, setSentTo] = useState('');
  const back = (
    <button className="link" onClick={onBack}>
      Volver a la entrada
    </button>
  );

  if (sentTo) {
    return (
      <Entry>
        <h1>Revisá tu correo</h1>
        <p>
          Si <b>{sentTo}</b> tiene cuenta, ya le va el enlace. Sirve por una hora y una sola vez.
        </p>
        <p className="muted">
          ¿No llega? Mirá en correo no deseado o hablá con quien administra RadarEPP.
        </p>
        <button
          className="pill"
          onClick={() => {
            setSentTo('');
          }}
        >
          Mandarlo otra vez
        </button>
        {back}
      </Entry>
    );
  }

  return (
    <Entry>
      <h1>Recuperá tu contraseña</h1>
      <p>Escribí tu correo y te mandamos un enlace para poner otra.</p>
      <Form
        action="Mandar el enlace"
        onSubmit={async (data) => {
          const email = field(data, 'email');
          const { error } = await auth.requestPasswordReset({ email });
          if (error) return explain(error);
          setSentTo(email);
          return undefined;
        }}
      >
        <label>
          Correo
          <input name="email" type="email" autoComplete="username" required />
        </label>
      </Form>
      {back}
    </Entry>
  );
}

/** Opens from the link in the mail. */
export function NewPassword() {
  const [state, setState] = useState<'asking' | 'done' | 'expired'>('asking');
  if (state !== 'asking') {
    return (
      <Entry>
        <h1>{state === 'done' ? 'Contraseña guardada' : 'Este enlace ya no sirve'}</h1>
        <p>
          {state === 'done'
            ? 'Entrá con tu correo y esta contraseña. Cerramos las sesiones que tenías abiertas.'
            : 'Se venció o ya se usó. Pedí otro desde la entrada, en «¿Olvidaste tu contraseña?».'}
        </p>
        {/* Leaves the used link behind. */}
        <a className="pill main" href={`${base}/`}>
          Ir a la entrada
        </a>
      </Entry>
    );
  }
  return (
    <Entry>
      <h1>Elegí tu contraseña</h1>
      <p>Al guardarla se cierran las sesiones abiertas en otros celulares y computadoras.</p>
      <Form
        action="Guardar la contraseña"
        onSubmit={async (data) => {
          const { error } = await auth.resetPassword({
            newPassword: passwordOf(data),
            token: location.hash.slice(1),
          });
          if (error?.code === 'INVALID_TOKEN') setState('expired');
          else if (error) return explain(error);
          else setState('done');
          return undefined;
        }}
      >
        <PasswordField
          label="Contraseña nueva"
          autoComplete="new-password"
          minLength={12}
          help="12 letras, números o signos como mínimo."
        />
      </Form>
    </Entry>
  );
}
