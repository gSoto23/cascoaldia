import type { Providers } from '@radarepp/schema';
import { useEffect, useState } from 'react';
import { auth, explain, loadProviders } from './access.js';
import { field, Form } from './Form.js';
import { SecondStep } from './SecondStep.js';
import { Entry, PasswordField, passwordOf } from './Entry.js';
import { Recover } from './Recover.js';
import { base } from './base.js';

const names = { google: 'Google', microsoft: 'Microsoft' } as const;

export function SignIn({ onDone }: { onDone: () => void }) {
  const [providers, setProviders] = useState<Providers>({ google: false, microsoft: false });
  const [step, setStep] = useState<'password' | 'code' | 'recover'>('password');
  const outsideError = new URLSearchParams(location.search).get('error');

  useEffect(() => {
    // Without the list there are no extra buttons, and the password still works.
    loadProviders().then(setProviders, () => undefined);
  }, []);

  const restart = () => {
    setStep('password');
  };
  if (step === 'recover') return <Recover onBack={restart} />;
  if (step === 'code') {
    return <SecondStep onDone={onDone} onRestart={restart} />;
  }

  return (
    <Entry>
      <h1>Entrá a tu cuenta</h1>
      <p className="muted">Para administradores de la cuenta.</p>
      <Form
        action="Entrar"
        initialError={outsideError ? explain({ code: outsideError }) : undefined}
        onSubmit={async (data) => {
          const { data: result, error } = await auth.signIn.email({
            email: field(data, 'email'),
            password: passwordOf(data),
          });
          if (error) return explain(error);
          if ('twoFactorRedirect' in result) setStep('code');
          else onDone();
          return undefined;
        }}
      >
        <label>
          Correo
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <PasswordField label="Contraseña" autoComplete="current-password" />
        <button
          type="button"
          className="link"
          onClick={() => {
            setStep('recover');
          }}
        >
          ¿Olvidaste tu contraseña?
        </button>
      </Form>
      {(['google', 'microsoft'] as const)
        .filter((provider) => providers[provider])
        .map((provider) => (
          <button
            key={provider}
            className="pill gray"
            onClick={() =>
              void auth.signIn.social({
                provider,
                callbackURL: `${base}/`,
                errorCallbackURL: `${base}/`,
              })
            }
          >
            Entrar con {names[provider]}
          </button>
        ))}
      <p className="muted aside">
        <b>¿Sos usuario o contratista?</b> No ocupás contraseña: abrí el enlace que te mandó la
        planta.
      </p>
    </Entry>
  );
}
