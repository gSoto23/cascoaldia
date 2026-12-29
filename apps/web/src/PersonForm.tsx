import { catalogSchema, createdSchema, peopleSchema } from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { field, Form } from './Form.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

/** Adds a person, or changes one when the address has an id. */
export function PersonForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: catalog, error, reload } = useData(catalogSchema, '/catalog');
  const { data: list } = useData(peopleSchema, '/people');
  const person = list?.people.find((one) => one.id === id);
  const contractor = person?.kind === 'contractor';
  const [positionId, setPosition] = useState<string>();
  const back = id ? `/personal/${id}` : '/personal';

  const chosen = positionId ?? person?.position.id ?? '';
  const position = catalog?.positions.find((one) => one.id === chosen);
  const items = catalog?.equipment.filter(({ id }) => position?.equipmentIds.includes(id)) ?? [];

  if (!catalog || !list) {
    return (
      <Shell>
        <Back to={back} />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }

  return (
    <FormPage
      back={back}
      title={id ? 'Editar los datos' : 'Agregar a una persona'}
      hint={
        contractor
          ? 'Su empresa y sus fechas se cambian en Contratistas.'
          : 'Al guardar vas a su expediente, para mandarle la inducción y entregarle el equipo.'
      }
    >
      {catalog.positions.length === 0 ? (
        <div className="part stack">
          <p>Primero hace falta al menos un puesto.</p>
          <Link className="pill main" to="/ajustes/puestos/nuevo">
            Crear un puesto
          </Link>
        </div>
      ) : (
        <Form
          action="Guardar"
          onSubmit={async (data) => {
            const input = {
              name: field(data, 'name'),
              employeeNumber: contractor ? null : field(data, 'employeeNumber'),
              positionId: field(data, 'positionId'),
              size: contractor ? null : field(data, 'size'),
            };
            try {
              const answer = await send(
                id ? `/people/${id}` : '/people',
                input,
                id ? 'PUT' : 'POST',
              );
              const saved = createdSchema.parse(await answer.json());
              await navigate(`/personal/${saved.id}`);
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            Nombre completo
            <input name="name" defaultValue={person?.name} minLength={3} maxLength={120} required />
          </label>
          <div className="pair">
            {!contractor && (
              <label>
                Número de empleado
                <input
                  name="employeeNumber"
                  defaultValue={person?.employeeNumber ?? ''}
                  maxLength={30}
                  aria-describedby="number-help"
                  required
                />
                <small id="number-help">El que usa la planta. No pongás la cédula.</small>
              </label>
            )}
            {!contractor && (
              <label>
                Talla
                <input name="size" defaultValue={person?.size ?? ''} maxLength={10} required />
              </label>
            )}
          </div>
          <label>
            Puesto
            <select
              name="positionId"
              value={chosen}
              onChange={(event) => {
                setPosition(event.target.value);
              }}
              required
            >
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
          {position && (
            <div className="kit" role="status">
              {items.length > 0 ? (
                <>
                  <small>En ese puesto se le pide:</small>
                  <ul>
                    {items.map((item) => (
                      <li key={item.id}>
                        <Sign tone="do" show={item.picture} size={38} />
                        {item.name}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <small className="bad">Ese puesto todavía no tiene equipo elegido.</small>
              )}
            </div>
          )}
        </Form>
      )}
    </FormPage>
  );
}
