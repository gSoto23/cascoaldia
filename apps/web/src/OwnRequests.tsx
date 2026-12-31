import {
  type OwnRequest,
  type OwnRequestInput,
  ownRequestsSchema,
  type RequestKind,
} from '@radarepp/schema';
import { useState } from 'react';
import { download, explainError, send, useData } from './api.js';
import { written } from './dates.js';
import { field, Form } from './Form.js';
import { DetailInput, KindChoice } from './Requests.js';

const names: Record<RequestKind, string> = {
  copy: 'Una copia de mis datos',
  correct: 'Corregir mis datos',
  delete: 'Borrar mis datos, o dejar de usarlos',
};

/** What a worker asks about their own data, and what they were answered. */
export function OwnRequests({ plant }: { plant: string }) {
  const { data, error, reload } = useData(ownRequestsSchema, '/profile/requests');
  const [kind, setKind] = useState<RequestKind>('copy');
  /** Chosen before sending. Another one, once it arrived. */
  const [id, setId] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState('');

  return (
    <>
      <p role="status">{message}</p>
      {data && data.requests.length > 0 && (
        <section className="part stack">
          <h2>Tus solicitudes</h2>
          <ul className="list">
            {data.requests.map((request) => (
              <li key={request.id} className="stack asked-data">
                <Answer request={request} onChange={reload} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="part stack">
        {error && <p role="alert">{error}</p>}
        <p>
          Le llega a {plant}, que responde por tus datos. Tiene 5 días hábiles para contestarte, y
          no te cuesta nada.
        </p>
        <Form
          key={id}
          action="Mandar la solicitud"
          onSubmit={async (form) => {
            try {
              const input = { id, kind, detail: field(form, 'detail') } satisfies OwnRequestInput;
              await send('/profile/requests', input);
              setId(crypto.randomUUID());
              setMessage('Tu solicitud ya llegó. Aquí mismo vas a ver la respuesta.');
              window.scrollTo(0, 0);
              await reload();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <KindChoice kind={kind} onChange={setKind} legend="¿Qué necesitás?" names={names} />
          <DetailInput kind={kind} />
        </Form>
      </section>
    </>
  );
}

const states = ({ state, dueOn, answeredOn }: OwnRequest): string => {
  switch (state) {
    case 'open':
      return `Te responden a más tardar el ${written(dueOn)}.`;
    case 'waiting':
      return `Falta que contestés. Tenés hasta el ${written(dueOn)}.`;
    case 'done':
      return `Atendida el ${written(answeredOn ?? dueOn)}.`;
    case 'refused':
      return `No se aceptó, ${written(answeredOn ?? dueOn)}.`;
  }
};

function Answer({ request, onChange }: { request: OwnRequest; onChange: () => Promise<void> }) {
  const { id, kind, state, detail, receivedOn, question, answer } = request;
  const [message, setMessage] = useState('');
  return (
    <>
      <div>
        <b>{names[kind]}</b>
        <small>
          Recibida el {written(receivedOn)}. {states(request)}
        </small>
      </div>
      {detail && <p>{detail}</p>}
      {question && (
        <p>
          <b>Te preguntan:</b> {question}
        </p>
      )}
      {state === 'waiting' && (
        <Form
          action="Contestar"
          onSubmit={async (form) => {
            try {
              await send(`/profile/requests/${id}/reply`, { text: field(form, 'text') });
              await onChange();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            Tu respuesta
            <textarea name="text" rows={3} minLength={3} maxLength={1000} required />
          </label>
        </Form>
      )}
      {answer && (
        <p>
          <b>Respuesta:</b> {answer}
        </p>
      )}
      {state === 'done' && kind === 'copy' && (
        <button
          className="pill main"
          onClick={() => {
            setMessage('Preparando el archivo…');
            download(`/profile/requests/${id}/copy`).then(
              () => {
                setMessage('');
              },
              (problem: unknown) => {
                setMessage(explainError(problem));
              },
            );
          }}
        >
          Descargar mi copia
        </button>
      )}
      {state === 'refused' && (
        <p>Si no estás conforme, podés acudir a la Agencia de Protección de Datos, PRODHAB.</p>
      )}
      {message && <p role="status">{message}</p>}
    </>
  );
}
