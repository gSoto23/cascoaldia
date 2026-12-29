import type { AccessDenied, Me } from '@radarepp/schema';
import { useCallback, useEffect, useState } from 'react';
import { auth, loadMe } from './access.js';
import { Administrator } from './Administrator.js';
import { Manager } from './Manager.js';
import { SetUpSecondStep } from './SetUpSecondStep.js';
import { SignIn } from './SignIn.js';
import { Screen } from './signs.js';

type State = Me | AccessDenied['code'] | 'LOADING' | 'OFFLINE';

export function App() {
  const [state, setState] = useState<State>('LOADING');

  const refresh = useCallback(() => {
    loadMe().then(setState, () => {
      setState('OFFLINE');
    });
  }, []);
  useEffect(refresh, [refresh]);

  async function signOut() {
    await auth.signOut();
    refresh();
  }

  switch (state) {
    case 'LOADING':
      return null;
    case 'SIGN_IN_REQUIRED':
      return <SignIn onDone={refresh} />;
    case 'COMPANY_REQUIRED':
      return (
        <Screen scene="warning">
          <h1>Falta tu empresa</h1>
          <p>Tu cuenta no tiene una empresa activa. Avisale a quien administra RadarEPP.</p>
          <button className="pill" onClick={() => void signOut()}>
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
    default:
      return <Manager me={state} onChange={refresh} onSignOut={() => void signOut()} />;
  }
}
