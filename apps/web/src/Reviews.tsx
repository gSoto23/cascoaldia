import { reasonText, reviewsSchema } from '@radarepp/schema';
import { useState } from 'react';
import { Link } from 'react-router';
import { explainError, send, useData } from './api.js';
import { Banner } from './Banner.js';
import { moment } from './dates.js';
import { Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

/** Who a station stopped. One person of the team checks it, and it is ready for everybody. */
export function Reviews() {
  const { data, error, reload } = useData(reviewsSchema, '/station-reviews');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function finish(id: string, wore: boolean) {
    setBusy(true);
    setMessage('');
    try {
      await send(`/station-reviews/${id}`, { wore });
      await reload();
      setMessage('Listo. Ya nadie más tiene que revisarlo.');
    } catch (problem) {
      setMessage(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell wide>
      <Banner title="Detenidos en la estación" drawing="entries" back="/ingresos">
        {data &&
          (data.waiting.length > 0 ? `${data.waiting.length} por revisar` : 'Nada por revisar')}
      </Banner>
      {data ? (
        <>
          <section className="stack">
            <p className="muted">
              Con que lo revise una persona del equipo basta. Para dejar entrar a alguien, escaneá
              su carné con un celular de portería.
            </p>
            <ul className="list reviews">
              {data.waiting.map((one) => (
                <li key={one.id}>
                  <Sign tone="stop" show="cross" size={40} />
                  <span className="grow">
                    <Link className="scanned" to={`/personal/${one.person.id}`}>
                      {one.person.name}
                    </Link>
                    {one.reasons.map((reason) => (
                      <small key={reasonText(reason)} className="bad">
                        {reasonText(reason)}
                      </small>
                    ))}
                    <small>
                      {moment(one.scannedAt)}, {one.phone}
                    </small>
                  </span>
                  <span className="buttons">
                    <button
                      className="pill gray small"
                      disabled={busy}
                      onClick={() => void finish(one.id, true)}
                    >
                      Listo: sí cumplía
                    </button>
                    <button
                      className="pill gray small"
                      disabled={busy}
                      onClick={() => void finish(one.id, false)}
                    >
                      Listo: no cumplía
                    </button>
                  </span>
                </li>
              ))}
              {data.waiting.length === 0 && <li>Nadie espera una revisión.</li>}
            </ul>
            <p role="status">{message}</p>
          </section>
          {data.done.length > 0 && (
            <section className="stack" aria-label="Listos hoy">
              <h2>Listos hoy</h2>
              <ul className="list reviews">
                {data.done.map((one) => (
                  <li key={one.id}>
                    <Sign tone="go" show="check" size={40} />
                    <span className="grow">
                      <Link className="scanned" to={`/personal/${one.person.id}`}>
                        {one.person.name}
                      </Link>
                      <small>{one.wore ? 'Sí cumplía' : 'No cumplía'}</small>
                      <small>
                        Lo revisó {one.by}, {moment(one.at)}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}
