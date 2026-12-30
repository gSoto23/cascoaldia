import type { AccessDenied, Me } from '@radarepp/schema';
import { useCallback, useEffect, useState } from 'react';
import { auth, loadMe } from './access.js';
import { Administrator } from './Administrator.js';
import { Manager } from './Manager.js';
import { SetUpSecondStep } from './SetUpSecondStep.js';
import { SignIn } from './SignIn.js';
import { Screen } from './signs.js';

type State = Me | AccessDenied | { code: 'LOADING' | 'OFFLINE' };

export function App() {
  const [state, setState] = useState<State>({ code: 'LOADING' });

  const refresh = useCallback(() => {
    loadMe().then(setState, () => {
      setState({ code: 'OFFLINE' });
    });
  }, []);
  useEffect(refresh, [refresh]);

  async function signOut() {
    await auth.signOut();
    refresh();
  }

  if (!('code' in state)) {
    return <Manager me={state} onChange={refresh} onSignOut={() => void signOut()} />;
  }
  switch (state.code) {
    case 'LOADING':
      return null;
    case 'SIGN_IN_REQUIRED':
      return <SignIn onDone={refresh} />;
    case 'COMPANY_REQUIRED':
      return (
        <Screen scene="warning">
          <h1>Tu cuenta no está activa</h1>
          <p>Avisale a quien administra RadarEPP.</p>
          <button className="pill" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </Screen>
      );
    case 'OTHER_ADDRESS':
      return (
        <Screen scene="check">
          <h1>Tu cuenta tiene su propia dirección</h1>
          <p>Guardala: por ahí entrás siempre, y nadie de otra cuenta puede usarla.</p>
          <a className="pill" href={state.address}>
            Ir a {state.address && new URL(state.address).host}
          </a>
          <button className="pill gray" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </Screen>
      );
    // Who runs the platform cannot go on without it.
    case 'SECOND_STEP_REQUIRED':
      return (
        <SetUpSecondStep
          back={
            <button className="link" onClick={() => void signOut()}>
              Cerrar sesión
            </button>
          }
          onDone={refresh}
        />
      );
    case 'ADMINISTRATOR':
      return <Administrator onSignOut={() => void signOut()} />;
    case 'OFFLINE':
      return (
        <Screen scene="warning">
          <h1>No hay conexión</h1>
          <p>No se pudo hablar con el servidor.</p>
          <button className="pill" onClick={refresh}>
            Intentar de nuevo
          </button>
        </Screen>
      );
  }
}
