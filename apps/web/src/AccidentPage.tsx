import {
  accidentAgents,
  type AccidentDetail,
  accidentDetailSchema,
  type AccidentFollow,
  accidentForms,
  accidentPlaces,
  type AccidentReport,
  type AccidentStudy,
  accidentTraumas,
  bodyParts,
  equipmentUse,
  type InsurerField,
  insurerFields,
  type InsurerInput,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { accidentTask } from './Accidents.js';
import { download, explainError, send, useData } from './api.js';
import { written } from './dates.js';
import { field, Form } from './Form.js';
import { FormPage, Waiting } from './Shell.js';
import { Sign } from './signs.js';

type Save = (what: string, body: unknown, method?: string) => Promise<string | undefined>;

/** One accident: what happened, what is left to do, and its reports. */
export function AccidentPage() {
  const { id = '' } = useParams();
  const { data, error, reload } = useData(accidentDetailSchema, `/accidents/${id}`);
  const [message, setMessage] = useState('');
  const [voiding, setVoiding] = useState(false);

  if (!data) {
    return (
      <FormPage back="/accidentes" title="Accidente">
        <Waiting error={error} onRetry={reload} />
      </FormPage>
    );
  }
  const { accident, summary, contractor, voided, today } = data;
  const { injury } = accident;
  const task = accidentTask(summary, today);

  const save: Save = async (what, body, method = 'PUT') => {
    try {
      await send(`/accidents/${id}/${what}`, body, method);
      await reload();
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };
  const take = async (kind: AccidentReport) => {
    setMessage('Preparando el archivo…');
    try {
      await download(`/accidents/${id}/report/${kind}`);
      setMessage('');
    } catch (problem) {
      setMessage(explainError(problem));
    }
  };

  return (
    <FormPage
      back="/accidentes"
      title={summary.person ?? 'Incidente sin lesión'}
      hint={`${written(accident.occurredOn)}, ${accident.occurredAt}. ${accident.where}`}
    >
      <div className="row due">
        <Sign
          {...(voided
            ? { tone: 'stop' as const, show: 'cross' as const }
            : (task?.sign ?? { tone: 'go' as const, show: 'check' as const }))}
          size={44}
        />
        <span className="grow">
          <b>{voided ? `No cuenta: ${voided.reason}` : (task?.text ?? 'Todo está al día')}</b>
          {voided && <small>Lo anuló {voided.by}</small>}
          {!voided && summary.insurerDueOn && (
            <small>Son 8 días hábiles desde el accidente. Los feriados no se descuentan.</small>
          )}
        </span>
      </div>

      <section className="part stack">
        <h2>Qué pasó</h2>
        <p>
          <b>Qué hacía:</b> {accident.activity}
        </p>
        <p>
          <b>Cómo ocurrió:</b> {accident.story}
        </p>
        <p>
          <b>Lugar:</b> {accidentPlaces[accident.place]}. {accident.route}
        </p>
        <p>
          <b>Usaba su equipo:</b> {equipmentUse[accident.equipment]}
        </p>
        {injury && (
          <>
            <p>
              <b>La lesión:</b>{' '}
              {[
                accidentForms[injury.form],
                accidentAgents[injury.agent],
                accidentTraumas[injury.trauma],
                injury.bodyParts.map((part) => bodyParts[part]).join(', '),
                injury.detail,
              ]
                .filter(Boolean)
                .join('. ')}
            </p>
            {injury.firstAid && (
              <p>
                <b>Primeros auxilios:</b> {injury.firstAid}
              </p>
            )}
            {injury.fatal && <p>La persona falleció.</p>}
          </>
        )}
        {accident.witnesses.length > 0 && (
          <p>
            <b>Quién lo vio:</b>{' '}
            {accident.witnesses
              .map(({ name, contact }) => (contact ? `${name} (${contact})` : name))
              .join(', ')}
          </p>
        )}
        <p>
          Lo registró {data.registeredBy}, {written(data.registeredOn)}.
        </p>
        {!voided && (
          <Link className="link" to={`/accidentes/${id}/editar`}>
            Corregir
          </Link>
        )}
      </section>

      {injury && !voided && !contractor && <InsurerNotice id={id} />}
      {injury && !voided && <Follow data={data} save={save} />}
      {!voided && <Study data={data} save={save} />}

      <section className="part stack">
        <h2>Reportes</h2>
        <button className="pill gray" onClick={() => void take('managers')}>
          Para jefaturas
        </button>
        <p>
          Qué pasó, por qué y qué se va a cambiar. No trae la cédula, los testigos ni el detalle de
          la lesión, salvo que lo hayas escrito en «Cómo ocurrió».
        </p>
        <button className="pill gray" onClick={() => void take('full')}>
          Expediente completo
        </button>
        <p>Para salud ocupacional. Tiene datos de salud: no lo mandés a cualquiera.</p>
        <p role="status">{message}</p>
      </section>

      {!voided && (
        <section className="part stack">
          {voiding ? (
            <Form
              action="Anular"
              onSubmit={(form) => save('void', { reason: field(form, 'reason') }, 'POST')}
            >
              <label>
                Por qué no cuenta
                <input
                  name="reason"
                  minLength={3}
                  maxLength={300}
                  placeholder="Se registró dos veces"
                  autoComplete="off"
                  required
                />
              </label>
              <small>Queda escrito y no se puede deshacer.</small>
            </Form>
          ) : (
            <button
              className="link"
              onClick={() => {
                setVoiding(true);
              }}
            >
              Se registró por error
            </button>
          )}
        </section>
      )}
    </FormPage>
  );
}

const tall: InsurerField[] = ['salaries', 'residence'];

/** What the INS asks and is not kept: it goes straight to the paper. */
function InsurerNotice({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="part stack">
      <h2>Aviso al INS</h2>
      <p>
        Un PDF con los datos en el mismo orden y con los números de casilla del formulario, para
        llenarlo en RT-Virtual. Lo que falte sale marcado.
      </p>
      {open ? (
        <Form
          action="Descargar los datos"
          onSubmit={async (form) => {
            try {
              const input: InsurerInput = Object.fromEntries(
                Object.keys(insurerFields).map((key) => [key, field(form, key)]),
              );
              await download(`/accidents/${id}/insurer`, input);
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <p>RadarEPP no guarda nada de esto. Escribí lo que tengás a mano; todo es opcional.</p>
          {(Object.keys(insurerFields) as InsurerField[]).map((key) => (
            <label key={key}>
              {insurerFields[key][1]}
              {tall.includes(key) ? (
                <textarea name={key} rows={3} maxLength={500} autoComplete="off" />
              ) : (
                <input name={key} maxLength={500} autoComplete="off" />
              )}
            </label>
          ))}
        </Form>
      ) : (
        <button
          className="pill gray"
          onClick={() => {
            setOpen(true);
          }}
        >
          Preparar el aviso
        </button>
      )}
    </section>
  );
}

function Follow({ data, save }: { data: AccidentDetail; save: Save }) {
  const { follow, accident, contractor, today, summary } = data;
  const date = (name: keyof AccidentFollow, label: string) => (
    <label>
      {label}
      <input
        type="date"
        name={name}
        defaultValue={follow[name] ?? ''}
        min={accident.occurredOn}
        max={today}
      />
    </label>
  );
  return (
    <section className="part stack">
      <h2>Seguimiento</h2>
      {summary.lostDays > 0 && <p>Días sin trabajar: {summary.lostDays}</p>}
      {contractor && <p>El aviso al INS le toca a la empresa contratista.</p>}
      <Form
        action="Guardar el seguimiento"
        onSubmit={(form) => {
          const day = (name: string) => field(form, name) || null;
          return save('follow', {
            stoppedOn: day('stoppedOn'),
            returnedOn: day('returnedOn'),
            reportedOn: day('reportedOn'),
            caseNumber: field(form, 'caseNumber'),
          } satisfies AccidentFollow);
        }}
      >
        {!contractor && (
          <div className="pair">
            {date('reportedOn', 'Se avisó al INS el')}
            <label>
              Número de caso
              <input
                name="caseNumber"
                defaultValue={follow.caseNumber}
                maxLength={60}
                autoComplete="off"
              />
            </label>
          </div>
        )}
        <div className="pair">
          {date('stoppedOn', 'Dejó de trabajar el')}
          {date('returnedOn', 'Volvió a trabajar el')}
        </div>
      </Form>
    </section>
  );
}

const EMPTY: AccidentStudy['actions'][number] = { what: '', who: '', dueOn: '', done: false };

/** Why it happened, and what will change so it does not happen again. */
function Study({ data: { study }, save }: { data: AccidentDetail; save: Save }) {
  const [open, setOpen] = useState(study !== null);
  const [actions, setActions] = useState(study?.actions ?? [EMPTY]);
  const [saved, setSaved] = useState(false);
  if (!open) {
    return (
      <section className="part stack">
        <h2>Investigación</h2>
        <p>Por qué pasó y qué se va a cambiar para que no se repita.</p>
        <button
          className="pill gray"
          onClick={() => {
            setOpen(true);
          }}
        >
          Investigarlo
        </button>
      </section>
    );
  }
  const change = (i: number, one: Partial<typeof EMPTY>) => {
    setActions(actions.map((old, at) => (at === i ? { ...old, ...one } : old)));
  };
  return (
    <section className="part stack">
      <h2>Investigación</h2>
      <Form
        action="Guardar la investigación"
        onSubmit={async (form) => {
          setSaved(false);
          const input = {
            acts: field(form, 'acts'),
            conditions: field(form, 'conditions'),
            roots: field(form, 'roots'),
            actions,
          } satisfies AccidentStudy;
          if (!input.acts && !input.conditions) {
            return 'Escribí qué se hizo mal, qué estaba mal, o las dos.';
          }
          const problem = await save('study', input);
          setSaved(!problem);
          return problem;
        }}
      >
        <label>
          ¿Qué se hizo de forma insegura?
          <textarea name="acts" rows={2} defaultValue={study?.acts} maxLength={2000} />
        </label>
        <label>
          ¿Qué estaba inseguro en el lugar, la máquina o el equipo?
          <textarea name="conditions" rows={2} defaultValue={study?.conditions} maxLength={2000} />
        </label>
        <label>
          ¿Por qué eso era posible?
          <textarea
            name="roots"
            rows={3}
            defaultValue={study?.roots}
            placeholder="No quedés en «se descuidó»: faltaba capacitación, prisa, mantenimiento…"
            minLength={3}
            maxLength={3000}
            required
          />
        </label>
        <h3>Qué se va a cambiar</h3>
        {actions.map((one, i) => (
          <fieldset className="action-plan" key={i}>
            <legend>Acción {i + 1}</legend>
            <label>
              Qué
              <input
                value={one.what}
                minLength={3}
                maxLength={500}
                autoComplete="off"
                required
                onChange={(event) => {
                  change(i, { what: event.target.value });
                }}
              />
            </label>
            <div className="pair">
              <label>
                Responsable
                <input
                  value={one.who}
                  minLength={3}
                  maxLength={120}
                  autoComplete="off"
                  required
                  onChange={(event) => {
                    change(i, { who: event.target.value });
                  }}
                />
              </label>
              <label>
                Para el
                <input
                  type="date"
                  value={one.dueOn}
                  required
                  onChange={(event) => {
                    change(i, { dueOn: event.target.value });
                  }}
                />
              </label>
            </div>
            <div className="row">
              <label className="accept grow">
                <input
                  type="checkbox"
                  checked={one.done}
                  onChange={(event) => {
                    change(i, { done: event.target.checked });
                  }}
                />
                <span>Ya se hizo</span>
              </label>
              {actions.length > 1 && (
                <button
                  type="button"
                  className="link"
                  aria-label={`Quitar la acción ${i + 1}`}
                  onClick={() => {
                    setActions(actions.filter((_, at) => at !== i));
                  }}
                >
                  Quitar
                </button>
              )}
            </div>
          </fieldset>
        ))}
        {actions.length < 20 && (
          <button
            type="button"
            className="pill gray"
            onClick={() => {
              setActions([...actions, EMPTY]);
            }}
          >
            Agregar otra acción
          </button>
        )}
      </Form>
      <p role="status">{saved && 'Guardado.'}</p>
    </section>
  );
}
