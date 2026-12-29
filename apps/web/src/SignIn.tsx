import type { Providers } from '@casco/schema';
import { useEffect, useState } from 'react';
import { auth, explain, loadProviders } from './access.js';
import { field, Form } from './Form.js';
import { SecondStep } from './SecondStep.js';
import { Logo } from './Logo.js';
import { Screen } from './signs.js';

const names = { google: 'Google', microsoft: 'Microsoft' } as const;

export function SignIn({ onDone }: { onDone: () => void }) {
  const [providers, setProviders] = useState<Providers>({ google: false, microsoft: false });
  const [needsCode, setNeedsCode] = useState(false);
  const outsideError = new URLSearchParams(location.search).get('error');

  useEffect(() => {
    // Without the list there are no extra buttons, and the password still works.
    loadProviders().then(setProviders, () => undefined);
  }, []);

  if (needsCode) {
    return (
      <SecondStep
        onDone={onDone}
        onRestart={() => {
          setNeedsCode(false);
        }}
      />
    );
  }

  return (
    <Screen scene="worker">
      <h1>
        <Logo />
      </h1>
      <Form
        action="Entrar"
        initialError={outsideError ? explain({ code: outsideError }) : undefined}
        onSubmit={async (data) => {
          const password = data.get('password');
          const { data: result, error } = await auth.signIn.email({
            email: field(data, 'email'),
            password: typeof password === 'string' ? password : '',
          });
          if (error) return explain(error);
          if ('twoFactorRedirect' in result) setNeedsCode(true);
          else onDone();
          return undefined;
        }}
      >
        <label>
          Correo
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Contraseña
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </Form>
      {(['google', 'microsoft'] as const)
        .filter((provider) => providers[provider])
        .map((provider) => (
          <button
            key={provider}
            className="pill white"
            onClick={() =>
              void auth.signIn.social({ provider, callbackURL: '/', errorCallbackURL: '/' })
            }
          >
            Entrar con {names[provider]}
          </button>
        ))}
    </Screen>
  );
}
