import { catalogSchema, personDetailSchema } from '@casco/schema';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { ExpirationText, withNames } from './expiration.js';
import { field, Form } from './Form.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';

/** A contractor brings the equipment, and the manager looks at it. Nobody signs. */
export function CheckEquipment() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useData(personDetailSchema, `/people/${id}`);
  const { data: catalog } = useData(catalogSchema, '/catalog');
  // The same id every time it is sent, so a lost answer never saves it twice.
  const [checkId] = useState(() => crypto.randomUUID());

  if (!data || !catalog) {
    return (
      <Shell>
        <Back to={`/personal/${id}`} />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const { person, today } = data;
  return (
    <Shell>
      <Back to={`/personal/${id}`} />
      <h1>¿Qué trae {person.name}?</h1>
      <p className="muted">Marcá solo lo que viste en buen estado.</p>
      <Form
        action="Guardar la revisión"
        onSubmit={async (form) => {
          const equipmentIds = form.getAll('equipment');
          if (equipmentIds.length === 0) return 'Marcá lo que revisaste.';
          try {
            await send(`/people/${id}/checks`, {
              id: checkId,
              equipmentIds,
              validUntil: field(form, 'validUntil'),
            });
            await navigate(`/personal/${id}`);
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <ul className="card list">
          {withNames(person, catalog).map((item) => (
            <li key={item.id}>
              <label className="line">
                <Sign tone="do" show={item.picture} size={46} />
                <span className="grow">
                  <b>{item.name}</b>
                  <ExpirationText expiresOn={item.expiresOn} today={today} missing="Sin revisar" />
                </span>
                <input type="checkbox" name="equipment" value={item.id} />
              </label>
            </li>
          ))}
        </ul>
        <label>
          ¿Hasta cuándo vale esta revisión?
          <input type="date" name="validUntil" min={today} required />
        </label>
      </Form>
    </Shell>
  );
}
