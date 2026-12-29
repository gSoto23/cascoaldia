import type { Me } from '@casco/schema';
import { useState } from 'react';
import { auth } from './access.js';
import { Screen } from './signs.js';

export function Home({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const [message, setMessage] = useState('');

  async function closeOthers() {
    const { error } = await auth.revokeOtherSessions();
    setMessage(error ? 'No se pudo. Intentá de nuevo.' : 'Listo: solo queda abierta esta sesión.');
  }

  return (
    <Screen sign="check">
      <h1>{me.company.name}</h1>
      <div className="card">
        <b>{me.name}</b>
        <p>{me.email}</p>
      </div>
      <p>¿Dejaste tu cuenta abierta en otro celular o computadora? Cerrala desde aquí.</p>
      <button className="pill white" onClick={() => void closeOthers()}>
        Cerrar las otras sesiones
      </button>
      <p role="status">{message}</p>
      <button className="pill" onClick={onSignOut}>
        Salir
      </button>
    </Screen>
  );
}
