import { type Attempt, attemptDetailSchema, type PersonDetail } from '@casco/schema';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { written } from './dates.js';
import { expiration, ExpirationSign, ExpirationText } from './expiration.js';
import { field, Form } from './Form.js';
import { createLink, ShareLink } from './ShareLink.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';
import { RETURN_TO } from './WorkerAccess.js';

interface Props {
  detail: PersonDetail;
  reload: () => Promise<void>;
}

/** Until when it is good, every exam, and the link to take it when it is needed. */
export function PersonInduction({ detail, reload }: Props) {
  const { person, today, inductions, inductionLinkExpiresOn } = detail;
  const { inductionExpiresOn: expiresOn } = person;
  const [message, setMessage] = useState('');
  const path = `/people/${person.id}/induction-link`;

  return (
    <section className="card stack" aria-label="Inducción">
      <div className="row">
        <ExpirationSign expiresOn={expiresOn} today={today} size={40} missing="Sin hacer" />
        <span className="grow">
          <h2>Inducción</h2>
          <ExpirationText expiresOn={expiresOn} today={today} missing="Sin hacer" />
        </span>
      </div>
      {expiration(expiresOn, today) !== 'good' && (
        <>
          <ShareLink
            path={path}
            page="/induccion"
            label={`Mandáselo solo a ${person.name}`}
            expiresOn={inductionLinkExpiresOn}
            onChange={reload}
          >
            Mandale un enlace: hace las lecciones y el examen en su celular, sin cuenta.
          </ShareLink>
          <button
            className="link"
            onClick={() => {
              createLink(path, '/induccion').then(
                (address) => {
                  sessionStorage.setItem(RETURN_TO, `/personal/${person.id}`);
                  location.href = address;
                },
                (problem: unknown) => {
                  setMessage(explainError(problem));
                },
              );
            }}
          >
            Hacerla ahora en este celular
          </button>
        </>
      )}
      <p className="error" role="alert">
        {message}
      </p>
      {inductions.map((attempt) => (
        <article className="delivery row" key={attempt.id}>
          <span className={`grow ${attempt.correction ? 'struck' : ''}`}>
            <b>{result(attempt)}</b>
            <small>{written(attempt.takenOn)}</small>
            {attempt.correction && <small className="bad">No cuenta</small>}
          </span>
          <Link className="link" to={`/inducciones/${attempt.id}`}>
            Ver el examen
          </Link>
        </article>
      ))}
    </section>
  );
}

const result = ({ expiresOn, correct, total }: Attempt) =>
  `${expiresOn ? 'Pasó' : 'No pasó'}: ${correct} de ${total}`;

/** The exact questions of that day, and what the person chose. */
export function AttemptPage() {
  const { id = '' } = useParams();
  const {
    data: attempt,
    error,
    reload,
  } = useData(attemptDetailSchema, `/induction-attempts/${id}`);
  if (!attempt) {
    return (
      <Shell open>
        <Back to="/personal" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const { person, correction, questions } = attempt;
  return (
    <Shell open>
      <Back to={`/personal/${person.id}`} />
      <h1>{result(attempt)}</h1>
      <p className="muted">
        {person.name}, {written(attempt.takenOn)}. Contestó la versión {attempt.version}.
      </p>
      <ol className="answers">
        {questions.map(({ text, options, answer, chosen }, i) => (
          <li key={i}>
            <h2>{text}</h2>
            <p className="row">
              <Sign
                tone={chosen === answer ? 'go' : 'stop'}
                show={chosen === answer ? 'check' : 'cross'}
                size={32}
                label={chosen === answer ? 'Bien' : 'Mal'}
              />
              {options[chosen]}
            </p>
            {chosen !== answer && <small>La correcta: {options[answer]}</small>}
          </li>
        ))}
      </ol>
      {correction ? (
        <p className="bad">
          No cuenta: {correction.reason} ({correction.correctedBy})
        </p>
      ) : (
        <Form
          action="Anular el examen"
          onSubmit={async (data) => {
            try {
              await send(`/induction-attempts/${id}/correction`, { reason: field(data, 'reason') });
              await reload();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            ¿Hubo un error, o lo hizo otra persona? Se conserva, pero deja de contar.
            <input name="reason" minLength={3} maxLength={300} required />
          </label>
        </Form>
      )}
    </Shell>
  );
}
