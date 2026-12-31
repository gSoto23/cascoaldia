import { dayOf } from '@radarepp/rules';
import { accountCopiesSchema } from '@radarepp/schema';
import { useState } from 'react';
import { useData } from './api.js';
import { base } from './base.js';
import { written } from './dates.js';
import { Waiting } from './Shell.js';

/** Preparing it takes a moment, and only then it is on the list. */
const SOON = 3000;

/** Everything in one file. The browser keeps it as it arrives: with videos it can be very large. */
export function AccountCopies() {
  const { data, error, reload } = useData(accountCopiesSchema, '/account-copies');
  const [asked, setAsked] = useState(false);
  return (
    <section className="stack">
      <h2>Copia de todos los datos</h2>
      <p>
        Un solo archivo ZIP con usuarios, entregas, firmas, fotos, cursos, exámenes, contratistas,
        documentos e ingresos. Lo que son listas viene en Excel. No borra nada.
      </p>
      <p>Tiene datos personales de toda tu gente. Guardalo solo donde lo vea quien debe verlo.</p>
      <a
        className="pill main"
        href={`${base}/api/account-copies/file`}
        download
        onClick={() => {
          setAsked(true);
          setTimeout(() => void reload(), SOON);
        }}
      >
        Descargar la copia
      </a>
      <p role="status">
        {asked && 'Preparando la copia. Tu navegador te muestra cómo va la descarga.'}
      </p>
      <h3>Quién la ha descargado</h3>
      {data ? (
        <ul className="list">
          {data.copies.map(({ id, takenBy, takenAt }) => (
            <li key={id} className="line">
              <span className="grow">
                <b>{takenBy}</b>
                <small>{written(dayOf(new Date(takenAt)))}</small>
              </span>
            </li>
          ))}
          {data.copies.length === 0 && <li className="line">Todavía nadie.</li>}
        </ul>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </section>
  );
}
