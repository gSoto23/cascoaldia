import { trainingPermissionSchema } from '@radarepp/schema';
import { useState } from 'react';
import { explainError, send, useData } from './api.js';

/** Whoever accepted the terms can take back this part. The manager does it when they ask. */
export function TrainingPermission({ personId }: { personId: string }) {
  const path = `/training-permissions/${personId}`;
  const { data, reload } = useData(trainingPermissionSchema, path);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!data?.accepted) return null;
  const { withdrawn, pictures } = data;

  async function change() {
    setBusy(true);
    setError('');
    try {
      await send(path, { allowed: withdrawn }, 'PUT');
      await reload();
    } catch (problem) {
      setError(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h3>Fotos para mejorar la estación</h3>
      <p>
        {withdrawn
          ? 'Retiró su permiso. No se guarda ninguna.'
          : pictures === 0
            ? 'Las aceptó en los términos. No hay ninguna guardada.'
            : `Las aceptó en los términos. Hay ${pictures} ${pictures === 1 ? 'guardada' : 'guardadas'}.`}
      </p>
      <button className="link" disabled={busy} onClick={() => void change()}>
        {withdrawn ? 'Devolver el permiso' : 'Quitar el permiso y borrar sus fotos'}
      </button>
      <p className="error" role="alert">
        {error}
      </p>
    </div>
  );
}
