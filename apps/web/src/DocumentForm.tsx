import type { Requirement } from '@casco/schema';
import { useState } from 'react';
import { explainError, send } from './api.js';
import { requirementName } from './standing.js';
import { field, Form } from './Form.js';
import { shrinkSheet } from './Photo.js';

interface Props {
  kind: Requirement;
  today: string;
  /** Where it goes: the manager and the company use different ones. */
  path: string;
  onSent: () => Promise<void>;
}

/** A PDF as it is, or a photo of the paper that the phone makes smaller. */
export function DocumentForm({ kind, today, path, onSent }: Props) {
  const [name, setName] = useState('');
  return (
    <Form
      action="Enviar"
      onSubmit={async (data) => {
        const file = data.get('file');
        if (!(file instanceof File) || file.size === 0) return 'Elegí el archivo.';
        let body: Blob = file;
        if (file.type.startsWith('image/')) {
          try {
            body = await shrinkSheet(file);
          } catch {
            return 'No se pudo abrir esa foto. Probá con otra.';
          }
        }
        try {
          await send(`${path}?kind=${kind}&expiresOn=${field(data, 'expiresOn')}`, body);
          await onSent();
          return undefined;
        } catch (problem) {
          return explainError(problem);
        }
      }}
    >
      <label className="pill gray upload">
        {name || 'Elegir PDF o foto'}
        <input
          type="file"
          name="file"
          accept="application/pdf,image/*"
          aria-label={`Archivo: ${requirementName[kind]}`}
          onChange={(event) => {
            setName(event.target.files?.[0]?.name ?? '');
          }}
        />
      </label>
      <label>
        ¿Hasta cuándo vale?
        <input type="date" name="expiresOn" min={today} required />
      </label>
    </Form>
  );
}
