import {
  type Accidents as Data,
  type AccidentSettings as Settings,
  accidentSettingsSchema,
  accidentsSchema,
  type AccidentSummary,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { download, explainError, send, useData } from './api.js';
import { today as now, written } from './dates.js';
import { field, Form } from './Form.js';
import { FormPage, Shell, Waiting } from './Shell.js';
import { Icon, Sign, type SignProps } from './signs.js';
import { Worker } from './Worker.js';

const days = (count: number) => `${count} ${count === 1 ? 'día' : 'días'}`;

/** What is left to do, the first thing first. */
export function accidentTask(
  one: AccidentSummary,
  today: string,
): { text: string; sign: Pick<SignProps, 'tone' | 'show'> } | null {
  if (one.voided) return null;
  if (one.insurerDueOn) {
    const late = one.insurerDueOn < today;
    return {
      text: late
        ? `Había que avisar al INS el ${written(one.insurerDueOn)}`
        : `Avisá al INS a más tardar el ${written(one.insurerDueOn)}`,
      sign: { tone: late ? 'stop' : 'warn', show: 'exclamation' },
    };
  }
  if (!one.studied) return { text: 'Falta investigarlo', sign: { tone: 'do', show: 'search' } };
  if (one.actionDueOn) {
    const late = one.actionDueOn < today;
    return {
      text: `Hay acciones por hacer, ${late ? 'vencidas desde' : 'para'} el ${written(one.actionDueOn)}`,
      sign: { tone: late ? 'stop' : 'do', show: late ? 'exclamation' : 'document' },
    };
  }
  return null;
}

/** How long the plant has been without accidents, and each one of them. */
export function Accidents() {
  const { data, error, reload } = useData(accidentsSchema, '/accidents');
  const register = (
    <Link className="pill main small" to="/accidentes/nuevo">
      Registrar
    </Link>
  );
  if (!data) {
    return (
      <Shell wide>
        <h1>Accidentes</h1>
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  return (
    <Shell wide action={register}>
      <header className="hero">
        <p>Accidentes</p>
        {data.days === null ? (
          <>
            <h1>¿Desde cuándo contamos?</h1>
            <Link className="pill" to="/accidentes/datos">
              Poner la fecha
            </Link>
          </>
        ) : (
          <>
            <h1>{days(data.days)} sin accidentes</h1>
            {data.daysWithoutLeave !== null && data.daysWithoutLeave !== data.days && (
              <p>{days(data.daysWithoutLeave)} sin que alguien deje de trabajar por uno</p>
            )}
          </>
        )}
        <Worker outfit={{ helmet: 'worn', vest: 'worn', gloves: 'worn', shoes: 'worn' }} />
      </header>
      <div className="today">
        <Link className="pill phone-only" to="/accidentes/nuevo">
          Registrar
        </Link>
        <List data={data} />
      </div>
    </Shell>
  );
}

function List({ data: { accidents, today } }: { data: Data }) {
  const [message, setMessage] = useState('');
  const thisYear = today.slice(0, 4);
  const [year, setYear] = useState(thisYear);
  const years = [...new Set([thisYear, ...accidents.map((one) => one.occurredOn.slice(0, 4))])];
  years.sort().reverse();
  const shown = accidents.filter((one) => one.occurredOn.startsWith(year));
  const hurt = shown.filter((one) => one.person && !one.voided && !one.commute);
  const take = async () => {
    setMessage('Preparando el archivo…');
    try {
      await download(`/accidents/year/${year}`);
      setMessage('');
    } catch (problem) {
      setMessage(explainError(problem));
    }
  };
  return (
    <section className="stack">
      <div className="row year">
        <h2 className="grow">El año</h2>
        <select
          aria-label="Año"
          value={year}
          onChange={(event) => {
            setYear(event.target.value);
          }}
        >
          {years.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
      </div>
      <dl className="totals">
        <div>
          <dt>Accidentes</dt>
          <dd>{hurt.length}</dd>
        </div>
        <div>
          <dt>Días sin trabajar</dt>
          <dd>{hurt.reduce((sum, one) => sum + one.lostDays, 0)}</dd>
        </div>
        <div>
          <dt>Incidentes sin lesión</dt>
          <dd>{shown.filter((one) => !one.person && !one.voided).length}</dd>
        </div>
      </dl>
      <ul className="list">
        {shown.map((one) => {
          const task = accidentTask(one, today);
          return (
            <li key={one.id}>
              <Link className="line" to={`/accidentes/${one.id}`}>
                <Sign {...(task?.sign ?? { tone: 'go', show: 'check' })} size={40} />
                <span className="grow">
                  <b>{one.person ?? 'Incidente sin lesión'}</b>
                  <small>
                    {written(one.occurredOn)}, {one.where}
                    {one.commute && '. De trayecto'}
                    {one.away && '. Todavía no vuelve'}
                  </small>
                  <small>{one.voided ? 'No cuenta' : (task?.text ?? 'Al día')}</small>
                </span>
                <span className="next">
                  <Icon name="back" size={20} />
                </span>
              </Link>
            </li>
          );
        })}
        {shown.length === 0 && <li className="line">No hay ninguno en {year}.</li>}
      </ul>
      <p className="muted">
        La cuenta empieza de nuevo con cada persona lesionada en el trabajo, también de un
        contratista. Los accidentes de trayecto y los incidentes sin lesión no la cortan.
      </p>
      <div className="links">
        <button className="link" onClick={() => void take()}>
          Descargar el año en Excel
        </button>
        <Link className="link" to="/accidentes/datos">
          Datos para el INS y fecha de inicio
        </Link>
      </div>
      <p role="status">{message}</p>
    </section>
  );
}

/** What every notice repeats, and the day to count from. */
export function AccidentSettings() {
  const { data, error, reload } = useData(accidentSettingsSchema, '/accidents/settings');
  const navigate = useNavigate();
  const input = (name: keyof Settings, label: string, value: string, max: number) => (
    <label>
      {label}
      <input name={name} defaultValue={value} maxLength={max} autoComplete="off" />
    </label>
  );
  return (
    <FormPage
      back="/accidentes"
      title="Datos de la planta"
      hint="Se escriben una vez y salen en cada aviso al INS."
    >
      {data ? (
        <Form
          action="Guardar"
          onSubmit={async (form) => {
            try {
              await send(
                '/accidents/settings',
                {
                  countingFrom: field(form, 'countingFrom') || null,
                  policy: field(form, 'policy'),
                  workplace: field(form, 'workplace'),
                  email: field(form, 'email'),
                  phone: field(form, 'phone'),
                  representative: field(form, 'representative'),
                } satisfies Settings,
                'PUT',
              );
              await navigate('/accidentes');
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            Último accidente antes de usar RadarEPP
            <input
              type="date"
              name="countingFrom"
              defaultValue={data.countingFrom ?? ''}
              max={now()}
            />
          </label>
          <small>Si nunca hubo, poné el día en que abrió la planta.</small>
          {input('policy', 'Número de póliza de riesgos del trabajo', data.policy, 60)}
          {input('workplace', 'Dirección donde se trabaja', data.workplace, 300)}
          {input('email', 'Correo de la empresa', data.email, 200)}
          {input('phone', 'Teléfono de la empresa', data.phone, 60)}
          {input(
            'representative',
            'Quien firma por la empresa: nombre, cédula y puesto',
            data.representative,
            200,
          )}
        </Form>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </FormPage>
  );
}
