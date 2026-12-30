import {
  catalogSchema,
  createdSchema,
  type Person,
  personDetailSchema,
  sizeKindsOf,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { EmergencyInputs, emergencyOf } from './EmergencyInputs.js';
import { field, Form } from './Form.js';
import { IdNumberInput } from './IdNumber.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';
import { SizeInputs, sizesOf } from './SizeInputs.js';

/** Adds a person, or changes one when the address has an id. */
export function PersonForm() {
  const { id } = useParams();
  return id ? <ChangePerson id={id} /> : <Fields />;
}

function ChangePerson({ id }: { id: string }) {
  const { data, error, reload } = useData(personDetailSchema, `/people/${id}`);
  if (data) return <Fields person={data.person} />;
  return (
    <Shell>
      <Back to={`/personal/${id}`} />
      <Waiting error={error} onRetry={reload} />
    </Shell>
  );
}

function Fields({ person }: { person?: Person }) {
  const id = person?.id;
  const navigate = useNavigate();
  const { data: catalog, error, reload } = useData(catalogSchema, '/catalog');
  const contractor = person?.kind === 'contractor';
  const [positionId, setPosition] = useState<string>();
  const back = id ? `/personal/${id}` : '/personal';

  const chosen = positionId ?? person?.position.id ?? '';
  const position = catalog?.positions.find((one) => one.id === chosen);
  const items = catalog?.equipment.filter(({ id }) => position?.equipmentIds.includes(id)) ?? [];
  const kinds = contractor ? [] : sizeKindsOf(items);

  if (!catalog) {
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
            const emergency = emergencyOf(data);
            if (typeof emergency === 'string') return emergency;
            const input = {
              emergency,
              name: field(data, 'name'),
              idNumber: field(data, 'idNumber'),
              positionId: field(data, 'positionId'),
              // The ones of another position stay, in case they come back to it.
              sizes: {
                ...Object.fromEntries(
                  Object.entries(person?.sizes ?? {}).filter(
                    ([kind]) => !kinds.some((asked) => asked === kind),
                  ),
                ),
                ...sizesOf(data, kinds),
              },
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
            <IdNumberInput defaultValue={person?.idNumber} />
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
          </div>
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
          <SizeInputs
            kinds={kinds}
            sizes={person?.sizes ?? {}}
            hint="Solo las de su equipo. Si no sabés una, dejala vacía: la persona la puede poner en su perfil."
          />
          <EmergencyInputs emergency={person?.emergency} />
        </Form>
      )}
    </FormPage>
  );
}
