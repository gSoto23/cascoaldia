import {
  type ContractorAccess as Access,
  contractorAccessSchema,
  type Requirement,
} from '@radarepp/schema';
import { useState } from 'react';
import { explainError, send, useData } from './api.js';
import { Footer } from './Footer.js';
import { RequirementLine } from './standing.js';
import { WorkerForm } from './ContractorPage.js';
import { written } from './dates.js';
import { DocumentForm } from './DocumentForm.js';
import { Screen, Sign } from './signs.js';

const path = '/contractor-access';

/** All a contractor sees: its papers and its people. Opens with a link, without an account. */
export function ContractorAccess() {
  const { data, error, reload } = useData(contractorAccessSchema, path);
  if (error) {
    return (
      <Screen scene="warning">
        <h1>No se pudo abrir</h1>
        <p>{error}</p>
        <button className="pill" onClick={() => void reload()}>
          Intentar de nuevo
        </button>
      </Screen>
    );
  }
  return data ? <Ready access={data} reload={reload} /> : null;
}

function Ready({ access, reload }: { access: Access; reload: () => Promise<void> }) {
  const { today, requirements, workers } = access;
  const [open, setOpen] = useState<Requirement>();
  const [message, setMessage] = useState('');

  return (
    <div className="whole">
      <main className="page solo">
        <h1>{access.contractor}</h1>
        <p className="muted">
          {access.plant} te pide esto para dejar pasar a tu gente. Este enlace sirve hasta el{' '}
          {written(access.linkExpiresOn)}. No lo compartás.
        </p>
        <h2>Documentos</h2>
        <section className="list" aria-label="Documentos">
          {requirements.map((requirement) => {
            const { kind, state, waiting, returned } = requirement;
            return (
              <div className="entry" key={kind}>
                <RequirementLine
                  requirement={requirement}
                  today={today}
                  action={
                    <button
                      className="link"
                      aria-expanded={open === kind}
                      onClick={() => {
                        setOpen(open === kind ? undefined : kind);
                      }}
                    >
                      {waiting ? 'Cambiar' : state === 'missing' ? 'Subir' : 'Renovar'}
                    </button>
                  }
                >
                  {waiting && <small>Enviado. La planta lo está revisando.</small>}
                  {returned && <small className="bad">Te lo devolvieron: {returned}</small>}
                </RequirementLine>
                {open === kind && (
                  <DocumentForm
                    kind={kind}
                    today={today}
                    path={`${path}/documents`}
                    onSent={async () => {
                      setOpen(undefined);
                      await reload();
                    }}
                  />
                )}
              </div>
            );
          })}
          {requirements.length === 0 && <p className="line">No te piden documentos.</p>}
        </section>

        <h2>Tu gente</h2>
        <section className="stack" aria-label="Tu gente">
          {workers.length > 0 && (
            <div className="entries">
              {workers.map((worker) => (
                <div className="line entry" key={worker.id}>
                  <span className="grow">
                    <b>{worker.name}</b>
                    <small>
                      {worker.job}.{' '}
                      {worker.endsOn
                        ? `Con autorización hasta el ${written(worker.endsOn)}`
                        : 'Espera la autorización de la planta'}
                    </small>
                  </span>
                  {worker.endsOn ? (
                    worker.endsOn < today && (
                      <Sign tone="stop" show="cross" size={34} label="Autorización terminada" />
                    )
                  ) : (
                    <button
                      className="link"
                      aria-label={`Quitar a ${worker.name}`}
                      onClick={() => {
                        setMessage('');
                        send(`${path}/workers/${worker.id}`, undefined, 'DELETE').then(
                          reload,
                          (problem: unknown) => {
                            setMessage(explainError(problem));
                          },
                        );
                      }}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <p className="error" role="alert">
            {message}
          </p>
          <p>Agregá a cada persona que va a entrar.</p>
          <WorkerForm path={`${path}/workers`} onSaved={reload} />
        </section>
      </main>
      <Footer />
    </div>
  );
}
