import type { Format } from '@radarepp/schema';
import { useState } from 'react';
import { download, explainError } from './api.js';
import { Icon } from './signs.js';

interface Props {
  /** Without the format, which goes at the end. */
  path: string;
  query?: string;
  /** What it is, for someone who does not see what is around the buttons. */
  label: string;
}

const formats = { pdf: 'PDF', xlsx: 'Excel' } as const satisfies Record<Format, string>;

/** The same report to print or to keep working on. */
export function Download({ path, query = '', label }: Props) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function take(format: Format) {
    setBusy(true);
    setMessage('Preparando el archivo…');
    try {
      await download(`/reports/${path}/${format}${query}`);
      setMessage('');
    } catch (problem) {
      setMessage(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="download">
      {(Object.keys(formats) as Format[]).map((format) => (
        <button
          key={format}
          type="button"
          className="pill gray small"
          disabled={busy}
          aria-label={`${label} en ${formats[format]}`}
          onClick={() => void take(format)}
        >
          <Icon name="download" size={17} /> {formats[format]}
        </button>
      ))}
      <p role="status">{message}</p>
    </div>
  );
}
