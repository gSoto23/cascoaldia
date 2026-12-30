import { linkSchema } from '@radarepp/schema';
import { type ReactNode, useState } from 'react';
import { explainError, send } from './api.js';
import { written } from './dates.js';
import { addressAt } from './base.js';

interface Props {
  /** Creates it with POST and turns it off with DELETE. */
  path: string;
  /** The screen it opens. */
  page: '/empresa' | '/perfil';
  label: string;
  expiresOn: string | null;
  onChange: () => Promise<void>;
  /** What it is for, while there is none. */
  children: ReactNode;
}

export async function createLink(path: string, page: Props['page']): Promise<string> {
  const { token } = linkSchema.parse(await (await send(path, {})).json());
  return addressAt(`${page}#${token}`);
}

/** The token appears only once, so it lives here until the manager leaves. */
export function ShareLink({ path, page, label, expiresOn, onChange, children }: Props) {
  const [address, setAddress] = useState('');
  const [message, setMessage] = useState('');

  async function run(work: () => Promise<void>) {
    setMessage('');
    try {
      await work();
      await onChange();
    } catch (problem) {
      setMessage(explainError(problem));
    }
  }

  function copy() {
    navigator.clipboard.writeText(address).then(
      () => {
        setMessage('Copiado.');
      },
      () => {
        setMessage('No se pudo copiar. Seleccioná el texto y copialo.');
      },
    );
  }

  return (
    <>
      <p>{expiresOn ? `Tiene un enlace que sirve hasta el ${written(expiresOn)}.` : children}</p>
      {address && (
        <>
          <label>
            {label}
            <input readOnly value={address} />
          </label>
          <button className="pill main" onClick={copy}>
            Copiar el enlace
          </button>
          {'share' in navigator && (
            <button
              className="pill gray"
              onClick={() => {
                // Closing the list of apps is not a problem to report.
                navigator.share({ url: address }).catch(() => undefined);
              }}
            >
              Compartirlo
            </button>
          )}
        </>
      )}
      <p role="status">{message}</p>
      <div className="links">
        <button
          className={address || expiresOn ? 'link' : 'pill main grow'}
          onClick={() =>
            void run(async () => {
              setAddress(await createLink(path, page));
            })
          }
        >
          {expiresOn ? 'Crear otro y apagar el anterior' : 'Crear el enlace'}
        </button>
        {expiresOn && (
          <button
            className="link"
            onClick={() =>
              void run(async () => {
                await send(path, undefined, 'DELETE');
                setAddress('');
              })
            }
          >
            Apagar el enlace
          </button>
        )}
      </div>
    </>
  );
}
