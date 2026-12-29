import { type ReactNode, useState } from 'react';

interface Props {
  action: string;
  /** Returns what to tell the person when it did not work. */
  onSubmit: (data: FormData) => Promise<string | undefined>;
  initialError?: string | undefined;
  children: ReactNode;
}

export function Form({ action, onSubmit, initialError, children }: Props) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function submit(data: FormData) {
    setBusy(true);
    setError(undefined);
    try {
      setError(await onSubmit(data));
    } catch {
      setError('No hay conexión con el servidor. Intentá de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit(new FormData(event.currentTarget));
      }}
    >
      {children}
      <p className="error" role="alert">
        {error}
      </p>
      <button className="pill main" disabled={busy}>
        {action}
      </button>
    </form>
  );
}

/** Text of a field that the browser already required. */
export function field(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === 'string' ? value.trim() : '';
}
