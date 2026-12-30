import {
  type ImportResult,
  importResultSchema,
  type ImportRow,
  writtenIdNumber,
} from '@radarepp/schema';
import { type ChangeEvent, useState } from 'react';
import { Link } from 'react-router';
import { explainError, send } from './api.js';
import { Back, Shell } from './Shell.js';
import { Screen, Sign } from './signs.js';

type State =
  | { step: 'choose'; problems: string[] }
  | { step: 'review'; rows: ImportRow[]; error?: string }
  | { step: 'sending'; rows: ImportRow[] }
  | { step: 'done'; result: ImportResult };

const count = (number: number) => (number === 1 ? '1 persona' : `${number} personas`);

export function ImportPeople() {
  const [state, setState] = useState<State>({ step: 'choose', problems: [] });

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      // Loaded only here: nobody else needs to download it.
      const { readPeople } = await import('./spreadsheet.js');
      const { rows, problems } = await readPeople(file);
      setState(problems.length > 0 ? { step: 'choose', problems } : { step: 'review', rows });
    } catch {
      setState({
        step: 'choose',
        problems: ['No se pudo abrir. Guardalo como libro de Excel (.xlsx) e intentá de nuevo.'],
      });
    }
  }

  async function load(rows: ImportRow[]) {
    setState({ step: 'sending', rows });
    try {
      const answer = await send('/people/import', { rows });
      setState({ step: 'done', result: importResultSchema.parse(await answer.json()) });
    } catch (problem) {
      setState({ step: 'review', rows, error: explainError(problem) });
    }
  }

  if (state.step === 'done') {
    const { created, updated, newPositions } = state.result;
    return (
      <Screen scene="check">
        <h1>Lista cargada</h1>
        <p>
          {count(created)} {created === 1 ? 'nueva' : 'nuevas'}
          {updated > 0 && ` y ${count(updated)} con datos actualizados`}.
        </p>
        {newPositions.length > 0 && (
          <div className="part stack">
            <p className="row">
              <Sign tone="warn" show="exclamation" size={40} />
              Se crearon puestos sin equipo. Elegí qué necesita cada uno.
            </p>
            <b>{newPositions.join(', ')}</b>
            <Link className="pill main" to="/ajustes/puestos">
              Elegir el equipo
            </Link>
          </div>
        )}
        <Link className="pill" to="/personal">
          Ver los usuarios
        </Link>
      </Screen>
    );
  }

  if (state.step === 'review' || state.step === 'sending') {
    const { rows } = state;
    return (
      <Shell>
        <Back to="/personal" />
        <h1>{count(rows.length)}</h1>
        <p>Así se leyeron las primeras filas. Si están bien, cargalas.</p>
        <ul className="list">
          {rows.slice(0, 5).map((row) => (
            <li className="line" key={row.idNumber}>
              <span className="grow">
                <b>{row.name}</b>
                <small>
                  {row.position}, talla {row.size}, cédula {writtenIdNumber(row.idNumber)}
                </small>
              </span>
            </li>
          ))}
        </ul>
        {state.step === 'review' && (
          <p className="error" role="alert">
            {state.error}
          </p>
        )}
        <button
          className="pill main"
          disabled={state.step === 'sending'}
          onClick={() => void load(rows)}
        >
          {state.step === 'sending' ? 'Cargando…' : `Cargar ${count(rows.length)}`}
        </button>
        <button
          className="pill gray"
          disabled={state.step === 'sending'}
          onClick={() => {
            setState({ step: 'choose', problems: [] });
          }}
        >
          Elegir otro archivo
        </button>
      </Shell>
    );
  }

  return (
    <Shell>
      <Back to="/personal" />
      <h1>Cargar desde Excel</h1>
      <p>
        La primera fila lleva estos títulos: <b>Cédula</b>, <b>Nombre completo</b>, <b>Puesto</b> y{' '}
        <b>Talla</b>. La cédula puede ir con guiones o sin ellos. Si los tenés, agregá{' '}
        <b>Contacto de emergencia</b> y <b>Teléfono de emergencia</b>.
      </p>
      <p>Si alguien ya está, se actualizan sus datos y conserva su carné y sus entregas.</p>
      {state.problems.length > 0 && (
        <div className="part stack" role="alert">
          <b className="bad">No se cargó nada. Corregí el archivo:</b>
          <ul className="problems">
            {state.problems.slice(0, 20).map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
          {state.problems.length > 20 && <p>Y {state.problems.length - 20} más.</p>}
        </div>
      )}
      <label className="pill main upload">
        Elegir el archivo
        <input type="file" accept=".xlsx" onChange={(event) => void open(event)} />
      </label>
      <a className="pill gray" href="/plantilla-personal.xlsx" download>
        Bajar una plantilla
      </a>
    </Shell>
  );
}
