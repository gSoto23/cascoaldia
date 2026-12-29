import {
  catalogSchema,
  contractorDetailSchema,
  idNumberSchema,
  peopleSchema,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { field, Form } from './Form.js';
import { IdNumberInput } from './IdNumber.js';
import { Back, Shell, Waiting } from './Shell.js';

/** Lets one person of a contractor in, between two dates. */
export function Permit() {
  const { id = '', workerId } = useParams();
  const navigate = useNavigate();
  const [written, setWritten] = useState<string>();
  const { data: detail, error, reload } = useData(contractorDetailSchema, `/contractors/${id}`);
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: list } = useData(peopleSchema, '/people');
  const worker = detail?.workers.find((one) => one.id === workerId);
  const back = `/contratistas/${id}`;

  if (!detail || !catalog || !list || !worker) {
    return (
      <Shell>
        <Back to={back} />
        <Waiting error={detail && !worker ? 'Eso ya no existe.' : error} onRetry={reload} />
      </Shell>
    );
  }

  const typed = idNumberSchema.safeParse(written ?? worker.idNumber ?? '').data;
  const known = typed ? list.people.find((one) => one.idNumber === typed) : undefined;
  const person = list.people.find((one) => one.id === worker.personId);

  return (
    <Shell>
      <Back to={back} />
      <h1>{worker.name}</h1>
      <p className="muted">
        {worker.job}, {detail.contractor.name}
      </p>
      {catalog.positions.length === 0 ? (
        <div className="part stack">
          <p>Primero hace falta al menos un puesto, para saber qué equipo necesita.</p>
          <Link className="pill main" to="/ajustes/puestos/nuevo">
            Crear un puesto
          </Link>
        </div>
      ) : (
        <Form
          action={worker.personId ? 'Guardar' : 'Autorizar'}
          onSubmit={async (data) => {
            const input = {
              startsOn: field(data, 'startsOn'),
              endsOn: field(data, 'endsOn'),
              areas: field(data, 'areas'),
              positionId: field(data, 'positionId'),
              idNumber: worker.personId ? null : field(data, 'idNumber'),
            };
            if (input.endsOn < input.startsOn) return 'La salida va después de la entrada.';
            try {
              await send(`/contractor-workers/${worker.id}/permit`, input, 'PUT');
              await navigate(back);
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          {!worker.personId && (
            <>
              <IdNumberInput defaultValue={worker.idNumber} onChange={setWritten} />
              {known && (
                <p role="status">
                  {known.kind === 'contractor'
                    ? `Ya vino antes: ${known.name}. Conserva su carné y su historial.`
                    : `Es la cédula de ${known.name}, que trabaja en la planta.`}
                </p>
              )}
            </>
          )}
          <label>
            Primer día
            <input
              type="date"
              name="startsOn"
              defaultValue={worker.startsOn ?? detail.today}
              required
            />
          </label>
          <label>
            Último día
            <input
              type="date"
              name="endsOn"
              min={detail.today}
              defaultValue={worker.endsOn ?? ''}
              required
            />
          </label>
          <label>
            ¿A qué áreas entra?
            <input name="areas" defaultValue={worker.areas} maxLength={200} required />
          </label>
          <label>
            Puesto, según el equipo que necesita
            <select name="positionId" defaultValue={person?.position.id ?? ''} required>
              <option value="" disabled>
                Elegí uno
              </option>
              {catalog.positions.map((position) => (
                <option key={position.id} value={position.id}>
                  {position.name}
                </option>
              ))}
            </select>
          </label>
        </Form>
      )}
    </Shell>
  );
}
