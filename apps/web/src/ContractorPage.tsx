import {
  type ContractorDetail,
  contractorDetailSchema,
  type ContractorDocument,
  linkSchema,
  type Requirement,
  type Worker,
} from '@casco/schema';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { problemText, requirementName, RequirementLine, standing } from './standing.js';
import { Confirm } from './Confirm.js';
import { written } from './dates.js';
import { DocumentForm } from './DocumentForm.js';
import { field, Form } from './Form.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

interface SectionProps {
  detail: ContractorDetail;
  reload: () => Promise<void>;
}

export function ContractorPage() {
  const { id = '' } = useParams();
  const { data: detail, error, reload } = useData(contractorDetailSchema, `/contractors/${id}`);
  if (!detail) {
    return (
      <Shell>
        <Back to="/contratistas" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const { contractor, requirements, documents, workers, today } = detail;
  const stopped = standing(requirements, today) === 'stop';
  const pending = documents.filter((document) => document.status === 'pending');

  return (
    <Shell>
      <Back to="/contratistas" />
      <h1>{contractor.name}</h1>
      {contractor.legalId && <p className="muted">Cédula jurídica {contractor.legalId}</p>}
      {stopped && (
        <p className="card row">
          <Sign tone="stop" show="cross" size={52} />
          <b className="grow">Nadie de esta empresa pasa hasta que sus documentos estén al día.</b>
        </p>
      )}
      {pending.map((document) => (
        <Review key={document.id} document={document} workers={workers} reload={reload} />
      ))}
      <Requirements detail={detail} reload={reload} />
      <Workers detail={detail} reload={reload} />
      <AccessLink detail={detail} reload={reload} />
      <section className="card stack">
        <h2>Contacto</h2>
        <p>
          {[contractor.contactName, contractor.contactEmail, contractor.contactPhone]
            .filter(Boolean)
            .join(', ') || 'Sin datos de contacto.'}
        </p>
        <Link className="link" to={`/contratistas/${id}/editar`}>
          Editar la empresa y lo que se le pide
        </Link>
      </section>
    </Shell>
  );
}

interface ReviewProps {
  document: ContractorDocument;
  workers: Worker[];
  reload: () => Promise<void>;
}

/** The manager reads it, confirms the date and decides. */
function Review({ document, workers, reload }: ReviewProps) {
  const [returning, setReturning] = useState(false);
  const { id, kind, expiresOn, status } = document;
  const known = workers.flatMap(({ personId, name }) => (personId ? [{ personId, name }] : []));

  const submit = (path: string, body: unknown) => async () => {
    try {
      await send(`/contractor-documents/${id}/${path}`, body);
      await reload();
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };

  return (
    <section className="card stack" aria-label={`Revisar: ${requirementName[kind]}`}>
      <div className="row">
        <Sign tone="do" show="document" size={56} />
        <span className="grow">
          <b>{requirementName[kind]}</b>
          <small>
            {status === 'pending'
              ? `Por revisar. Llegó el ${written(document.sentOn)}`
              : 'Ya aprobada'}
          </small>
        </span>
      </div>
      <a className="link" href={`/api/contractor-documents/${id}/file`} target="_blank">
        Abrir el documento
      </a>
      {returning ? (
        <Form
          key="return"
          action="Devolver"
          onSubmit={(data) => submit('return', { reason: field(data, 'reason') })()}
        >
          <label>
            ¿Qué tiene que corregir? La empresa lo va a leer.
            <input name="reason" minLength={3} maxLength={300} required autoFocus />
          </label>
        </Form>
      ) : (
        <Form
          key="approve"
          action="Aprobar"
          onSubmit={(data) =>
            submit('approval', {
              expiresOn: field(data, 'expiresOn'),
              personIds: data.getAll('people'),
            })()
          }
        >
          <label>
            Vale hasta, según el documento
            <input type="date" name="expiresOn" defaultValue={expiresOn} required />
          </label>
          {kind === 'payroll' && (
            <fieldset>
              <legend>¿Quiénes aparecen en la planilla?</legend>
              {known.map(({ personId, name }) => (
                <label key={personId} className="line">
                  <span className="grow">{name}</span>
                  <input
                    type="checkbox"
                    name="people"
                    value={personId}
                    defaultChecked={
                      status === 'approved' &&
                      !workers.some(
                        (worker) =>
                          worker.personId === personId &&
                          worker.problems.includes('not_on_payroll'),
                      )
                    }
                  />
                </label>
              ))}
              {known.length === 0 && (
                <small>Autorizá primero a su gente, y después revisá la planilla.</small>
              )}
            </fieldset>
          )}
        </Form>
      )}
      <button
        className="link"
        onClick={() => {
          setReturning(!returning);
        }}
      >
        {returning ? 'Volver a revisar' : 'Devolver con un motivo'}
      </button>
    </section>
  );
}

function Requirements({ detail, reload }: SectionProps) {
  const { contractor, requirements, documents, workers, today } = detail;
  const [open, setOpen] = useState<{ kind: Requirement; form: 'upload' | 'review' }>();
  const missing = workers.some((worker) => worker.problems.includes('not_on_payroll'));

  return (
    <section className="card list" aria-label="Documentos">
      {requirements.map((requirement) => {
        const { kind, state, expiresOn } = requirement;
        const current = documents.find(
          (one) => one.kind === kind && one.status === 'approved' && one.expiresOn === expiresOn,
        );
        const shown = open?.kind === kind ? open.form : undefined;
        const toggle = (form: 'upload' | 'review') => () => {
          setOpen(shown === form ? undefined : { kind, form });
        };
        return (
          <div className="entry" key={kind}>
            <RequirementLine
              requirement={requirement}
              today={today}
              action={
                <button
                  className="link"
                  aria-expanded={shown === 'upload'}
                  onClick={toggle('upload')}
                >
                  {state === 'missing' ? 'Subir' : 'Renovar'}
                </button>
              }
            >
              {kind === 'payroll' && state === 'valid' && missing && (
                <small className="bad">Hay gente que no aparece</small>
              )}
              {current && (
                <button
                  className="link"
                  aria-expanded={shown === 'review'}
                  onClick={toggle('review')}
                >
                  Ver o corregir
                </button>
              )}
            </RequirementLine>
            {shown === 'upload' && (
              <DocumentForm
                kind={kind}
                today={today}
                path={`/contractors/${contractor.id}/documents`}
                onSent={async () => {
                  setOpen(undefined);
                  await reload();
                }}
              />
            )}
            {shown === 'review' && current && (
              <Review
                document={current}
                workers={workers}
                reload={async () => {
                  setOpen(undefined);
                  await reload();
                }}
              />
            )}
          </div>
        );
      })}
      {requirements.length === 0 && (
        <p className="line">No le pedís documentos. Su gente pasa solo con la autorización.</p>
      )}
    </section>
  );
}

function Workers({ detail, reload }: SectionProps) {
  const { contractor, workers } = detail;
  const [removing, setRemoving] = useState<Worker>();
  const [message, setMessage] = useState('');
  return (
    <section className="card stack" aria-label="Su gente">
      <h2>Su gente</h2>
      <div className="entries">
        {workers.map((worker) => (
          <div className="entry" key={worker.id}>
            <div className="line">
              <span className="grow">
                <b>{worker.name}</b>
                <small>
                  {worker.endsOn
                    ? `${worker.job}. Hasta el ${written(worker.endsOn)}. ${worker.areas}`
                    : worker.job}
                </small>
                {worker.problems.map((problem) => (
                  <small key={problem} className="bad">
                    {problemText[problem]}
                  </small>
                ))}
              </span>
              {worker.personId &&
                (worker.problems.length > 0 ? (
                  <Sign tone="stop" show="cross" size={36} label="No pasa" />
                ) : (
                  <Sign tone="go" show="check" size={32} label="Autorización al día" />
                ))}
            </div>
            <div className="links">
              <Link to={`/contratistas/${contractor.id}/personas/${worker.id}`}>
                {worker.personId ? 'Cambiar fechas' : 'Autorizar'}
              </Link>
              {worker.personId && <Link to={`/personal/${worker.personId}`}>Expediente</Link>}
              <button
                className="link"
                aria-label={`Quitar a ${worker.name}`}
                onClick={() => {
                  setRemoving(worker);
                }}
              >
                Quitar
              </button>
            </div>
            {removing?.id === worker.id && (
              <Confirm
                question={`${worker.name} sale de la lista de esta empresa. Su historial en la planta se conserva.`}
                action="Quitar de la empresa"
                onCancel={() => {
                  setRemoving(undefined);
                }}
                onConfirm={async () => {
                  try {
                    await send(`/contractor-workers/${worker.id}`, undefined, 'DELETE');
                    setMessage('');
                    setRemoving(undefined);
                    await reload();
                  } catch (problem) {
                    setMessage(explainError(problem));
                  }
                }}
              />
            )}
          </div>
        ))}
      </div>
      <p className="error" role="alert">
        {message}
      </p>
      <WorkerForm path={`/contractors/${contractor.id}/workers`} onSaved={reload} />
    </section>
  );
}

/** Also for the company: a name and a job, and nothing else about the person. */
export function WorkerForm({ path, onSaved }: { path: string; onSaved: () => Promise<void> }) {
  // A new key empties the form.
  const [count, setCount] = useState(0);
  return (
    <Form
      key={count}
      action="Agregar a la lista"
      onSubmit={async (data) => {
        try {
          await send(path, { name: field(data, 'name'), job: field(data, 'job') });
          await onSaved();
          setCount(count + 1);
          return undefined;
        } catch (problem) {
          return explainError(problem);
        }
      }}
    >
      <label>
        Nombre completo
        <input name="name" minLength={3} maxLength={120} autoComplete="off" required />
      </label>
      <label>
        ¿Qué trabajo hace?
        <input name="job" maxLength={80} autoComplete="off" required />
      </label>
    </Form>
  );
}

/** The token appears only once, so it lives here until the manager leaves. */
function AccessLink({ detail, reload }: SectionProps) {
  const { contractor, linkExpiresOn } = detail;
  const [address, setAddress] = useState('');
  const [message, setMessage] = useState('');
  const path = `/contractors/${contractor.id}/link`;

  async function run(work: () => Promise<void>) {
    setMessage('');
    try {
      await work();
      await reload();
    } catch (problem) {
      setMessage(explainError(problem));
    }
  }

  return (
    <section className="card stack" aria-label="Enlace para la empresa">
      <h2>Enlace para la empresa</h2>
      <p>
        {linkExpiresOn
          ? `Tiene un enlace que sirve hasta el ${written(linkExpiresOn)}.`
          : 'Con él sube sus documentos y su gente, sin cuenta. No ve nada de la planta.'}
      </p>
      {address && (
        <>
          <label>
            Mandáselo solo a su contacto
            <input readOnly value={address} />
          </label>
          <button
            className="pill blue"
            onClick={() => {
              navigator.clipboard.writeText(address).then(
                () => {
                  setMessage('Copiado.');
                },
                () => {
                  setMessage('No se pudo copiar. Seleccioná el texto y copialo.');
                },
              );
            }}
          >
            Copiar el enlace
          </button>
        </>
      )}
      <p role="status">{message}</p>
      <button
        className={address || linkExpiresOn ? 'link' : 'pill blue'}
        onClick={() =>
          void run(async () => {
            const { token } = linkSchema.parse(await (await send(path, {})).json());
            setAddress(`${location.origin}/empresa#${token}`);
          })
        }
      >
        {linkExpiresOn ? 'Crear otro y apagar el anterior' : 'Crear el enlace'}
      </button>
      {linkExpiresOn && (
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
    </section>
  );
}
