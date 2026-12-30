import {
  type ContractorDetail,
  contractorDetailSchema,
  type ContractorDocument,
  problemText,
  type Requirement,
  requirementName,
  type Worker,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { RequirementLine, standing } from './standing.js';
import { Confirm } from './Confirm.js';
import { written } from './dates.js';
import { Download } from './Download.js';
import { DocumentForm } from './DocumentForm.js';
import { field, Form } from './Form.js';
import { IdNumberInput } from './IdNumber.js';
import { ShareLink } from './ShareLink.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';
import { base } from './base.js';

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
  const state = standing(requirements, today);
  const pending = documents.filter((document) => document.status === 'pending');
  const contact = [contractor.contactName, contractor.contactEmail, contractor.contactPhone].filter(
    Boolean,
  );

  return (
    <Shell wide>
      <header className="row heading">
        <Back to="/contratistas" />
        <span className="grow">
          <h1>{contractor.name}</h1>
          {contractor.legalId && <p className="muted">Cédula jurídica {contractor.legalId}</p>}
        </span>
        <Link className="pill gray small" to={`/contratistas/${id}/editar`}>
          Editar el contratista
        </Link>
      </header>
      <p className="band row">
        {state === 'stop' && (
          <>
            <Sign tone="stop" show="cross" size={52} />
            <b className="grow">
              Nadie de este contratista pasa hasta que sus documentos estén al día.
            </b>
          </>
        )}
        {state === 'warn' && (
          <>
            <Sign tone="warn" show="exclamation" size={56} />
            <b className="grow">Todavía pasan, pero tiene un documento por vencer.</b>
          </>
        )}
        {state === 'go' && (
          <>
            <Sign tone="go" show="check" size={48} />
            <b className="grow">El contratista está al día.</b>
          </>
        )}
      </p>
      <div className="with-aside">
        <div className="stack">
          {pending.map((document) => (
            <Review key={document.id} document={document} workers={workers} reload={reload} />
          ))}
          <Requirements detail={detail} reload={reload} />
          <Workers detail={detail} reload={reload} />
        </div>
        <aside>
          <AccessLink detail={detail} reload={reload} />
          <section className="part stack">
            <h2>Contacto</h2>
            <div>
              {contact.map((one) => (
                <p key={one}>{one}</p>
              ))}
              {contact.length === 0 && <p>Sin datos de contacto.</p>}
            </div>
          </section>
          <section className="part stack">
            <h2>Historial</h2>
            <p>Documentos, personas e ingresos de su gente.</p>
            <Download path={`contractors/${id}`} label={`Historial de ${contractor.name}`} />
          </section>
        </aside>
      </div>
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
    <section className="part stack" aria-label={`Revisar: ${requirementName[kind]}`}>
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
      <a className="link" href={`${base}/api/contractor-documents/${id}/file`} target="_blank">
        Abrir el documento
      </a>
      {returning ? (
        <Form
          key="return"
          action="Devolver"
          onSubmit={(data) => submit('return', { reason: field(data, 'reason') })()}
        >
          <label>
            ¿Qué tiene que corregir? El contratista lo va a leer.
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
    <section className="list" aria-label="Documentos">
      <h2>Documentos</h2>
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
  const [adding, setAdding] = useState(workers.length === 0);
  return (
    <section className="list" aria-label="Su gente">
      <div className="row spread">
        <h2>Su gente</h2>
        <button
          className="pill gray small"
          aria-expanded={adding}
          onClick={() => {
            setAdding(!adding);
          }}
        >
          {adding ? 'Cerrar' : 'Agregar persona'}
        </button>
      </div>
      {adding && <WorkerForm path={`/contractors/${contractor.id}/workers`} onSaved={reload} />}
      <div>
        {workers.map((worker) => (
          <div className="entry" key={worker.id}>
            <div className="line worker-line">
              {!worker.personId ? (
                <Sign tone="do" show="person" size={40} label="Falta autorizar" />
              ) : worker.problems.length > 0 ? (
                <Sign tone="stop" show="cross" size={40} label="No pasa" />
              ) : (
                <Sign tone="go" show="check" size={36} label="Autorización al día" />
              )}
              <span className="grow">
                <b>{worker.name}</b>
                <small>
                  {worker.endsOn
                    ? `${worker.job}. Hasta el ${written(worker.endsOn)}. ${worker.areas}`
                    : worker.job}
                </small>
                {/* The papers of the company are above: here, only once. */}
                {worker.problems.some((problem) => problem in requirementName) && (
                  <small className="bad">Su empresa no está al día.</small>
                )}
                {worker.problems
                  .filter((problem) => !(problem in requirementName))
                  .map((problem) => (
                    <small key={problem} className="bad">
                      {problemText[problem]}
                    </small>
                  ))}
              </span>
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
            </div>
            {removing?.id === worker.id && (
              <Confirm
                question={`${worker.name} sale de la lista de este contratista. Su historial en la planta se conserva.`}
                action="Quitar del contratista"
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
          await send(path, {
            idNumber: field(data, 'idNumber'),
            name: field(data, 'name'),
            job: field(data, 'job'),
          });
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
      <IdNumberInput />
      <label>
        ¿Qué trabajo hace?
        <input name="job" maxLength={80} autoComplete="off" required />
      </label>
    </Form>
  );
}

function AccessLink({ detail, reload }: SectionProps) {
  return (
    <section className="part stack" aria-label="Enlace para el contratista">
      <h2>Enlace para el contratista</h2>
      <ShareLink
        path={`/contractors/${detail.contractor.id}/link`}
        page="/empresa"
        label="Mandáselo solo a su contacto"
        expiresOn={detail.linkExpiresOn}
        onChange={reload}
      >
        Con él sube sus documentos y su gente, sin cuenta. No ve nada de la planta.
      </ShareLink>
    </section>
  );
}
