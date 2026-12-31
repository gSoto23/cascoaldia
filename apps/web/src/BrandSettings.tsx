import { brandSchema } from '@radarepp/schema';
import { type ChangeEvent, useState } from 'react';
import { explainError, send, useData } from './api.js';
import { base } from './base.js';
import { field, Form } from './Form.js';
import { shrinkLogo } from './Photo.js';
import { Waiting } from './Shell.js';

/** Without one, what is printed has a thin gray line. */
const NO_COLOR = '#12261f';

/** What the PDFs of the account carry on top. */
export function BrandSettings({ company }: { company: string }) {
  const { data, error, reload } = useData(brandSchema, '/brand');
  const [message, setMessage] = useState('');

  const save = async (path: string, body: unknown, method = 'PUT') => {
    try {
      await send(path, body, method);
      await reload();
      setMessage('Guardado.');
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };
  const change = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const [file] = target.files ?? [];
    target.value = '';
    if (!file) return;
    setMessage('Guardando el logo…');
    const logo = await shrinkLogo(file).catch(() => undefined);
    const problem = logo
      ? await save('/brand/logo', logo)
      : 'Esa imagen no se pudo abrir. Probá con un PNG o un JPG.';
    if (problem) setMessage(problem);
  };

  return (
    <section className="stack">
      <h2>Marca</h2>
      <p>El logo y el color de tu empresa salen arriba en los reportes y en el afiche.</p>
      {data ? (
        <>
          <div
            className="letterhead"
            style={{ borderColor: data.color ?? undefined }}
            aria-label="Así se ve arriba en los PDF"
            role="group"
          >
            {data.logoId ? (
              <>
                <img src={`${base}/api/brand/logo?v=${data.logoId}`} alt="Logo de tu empresa" />
                <small>{company}</small>
              </>
            ) : (
              <b>{company}</b>
            )}
          </div>
          <div className="row">
            <label className="pill gray small upload">
              {data.logoId ? 'Cambiar el logo' : 'Agregar el logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void change(event)}
              />
            </label>
            {data.logoId && (
              <button
                className="link"
                onClick={() => {
                  void save('/brand/logo', undefined, 'DELETE').then((problem) => {
                    if (problem) setMessage(problem);
                  });
                }}
              >
                Quitar el logo
              </button>
            )}
          </div>
          <p className="muted">Usá uno que se vea bien sobre blanco. Solo el de tu empresa.</p>
          <Form
            action="Guardar el color"
            onSubmit={(form) => save('/brand', { color: field(form, 'color') })}
          >
            <label>
              Color de tu empresa
              <input type="color" name="color" defaultValue={data.color ?? NO_COLOR} />
            </label>
          </Form>
          <p role="status">{message}</p>
        </>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </section>
  );
}
