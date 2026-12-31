import {
  accidentAgents,
  accidentDetailSchema,
  type AccidentDetail,
  accidentForms,
  type AccidentInput,
  accidentPlaces,
  accidentTraumas,
  bodyParts,
  equipmentUse,
} from '@radarepp/schema';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { today as now } from './dates.js';
import { field, Form } from './Form.js';
import { ChoosePerson } from './Requests.js';
import { FormPage, Waiting } from './Shell.js';

/** A new one, or the correction of what was written. */
export function AccidentForm() {
  const { id } = useParams();
  return id ? <Correct id={id} /> : <Fields />;
}

function Correct({ id }: { id: string }) {
  const { data, error, reload } = useData(accidentDetailSchema, `/accidents/${id}`);
  return data ? (
    <Fields detail={data} />
  ) : (
    <FormPage back={`/accidentes/${id}`} title="Corregir">
      <Waiting error={error} onRetry={reload} />
    </FormPage>
  );
}

function Fields({ detail }: { detail?: AccidentDetail }) {
  const old = detail?.accident;
  const navigate = useNavigate();
  const [id] = useState(() => detail?.summary.id ?? crypto.randomUUID());
  const [hurt, setHurt] = useState(old ? old.injury !== null : true);
  const [person, setPerson] = useState(
    old?.injury ? { id: old.injury.personId, name: detail?.summary.person ?? '' } : null,
  );
  const [place, setPlace] = useState<AccidentInput['place']>(old?.place ?? 'usual');
  const [witnesses, setWitnesses] = useState(old?.witnesses ?? []);

  return (
    <FormPage
      back={detail ? `/accidentes/${id}` : '/accidentes'}
      title={detail ? 'Corregir' : 'Registrar'}
      hint="Primero atendé a la persona. Después escribí lo que pasó, tal como te lo contaron."
    >
      <Form
        action="Guardar"
        onSubmit={async (form) => {
          const chosen = form.getAll('bodyParts') as (keyof typeof bodyParts)[];
          if (hurt && !person) return 'Falta decir quién se lesionó.';
          if (hurt && chosen.length === 0) return 'Falta marcar qué parte del cuerpo se lesionó.';
          try {
            const input = {
              occurredOn: field(form, 'occurredOn'),
              occurredAt: field(form, 'occurredAt'),
              shift: field(form, 'shift'),
              place,
              where: field(form, 'where'),
              route: field(form, 'route'),
              activity: field(form, 'activity'),
              story: field(form, 'story'),
              equipment: field(form, 'equipment') as AccidentInput['equipment'],
              witnesses: witnesses.filter((one) => one.name.trim()),
              injury:
                hurt && person
                  ? {
                      personId: person.id,
                      form: field(form, 'form') as keyof typeof accidentForms,
                      agent: field(form, 'agent') as keyof typeof accidentAgents,
                      trauma: field(form, 'trauma') as keyof typeof accidentTraumas,
                      bodyParts: chosen,
                      detail: field(form, 'detail'),
                      firstAid: field(form, 'firstAid'),
                      fatal: form.get('fatal') === 'on',
                    }
                  : null,
            } satisfies AccidentInput;
            await send(`/accidents/${id}`, input, 'PUT');
            await navigate(`/accidentes/${id}`, { replace: true });
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <fieldset className="reasons">
          <legend>¿Alguien salió lesionado?</legend>
          <label>
            <input
              type="radio"
              name="hurt"
              checked={hurt}
              onChange={() => {
                setHurt(true);
              }}
            />
            Sí, es un accidente
          </label>
          <label>
            <input
              type="radio"
              name="hurt"
              checked={!hurt}
              onChange={() => {
                setHurt(false);
              }}
            />
            No, es un incidente
          </label>
        </fieldset>

        {hurt &&
          (person ? (
            <div className="row">
              <b className="grow">{person.name}</b>
              <button
                type="button"
                className="link"
                onClick={() => {
                  setPerson(null);
                }}
              >
                Cambiar
              </button>
            </div>
          ) : (
            <div>
              <h2>¿Quién?</h2>
              <ChoosePerson onChoose={setPerson} />
            </div>
          ))}

        <h2>Cuándo y dónde</h2>
        <div className="pair">
          <label>
            Fecha
            <input
              type="date"
              name="occurredOn"
              defaultValue={old?.occurredOn ?? now()}
              max={now()}
              required
            />
          </label>
          <label>
            Hora
            <input type="time" name="occurredAt" defaultValue={old?.occurredAt} required />
          </label>
        </div>
        <label>
          Horario de ese día (opcional)
          <input
            name="shift"
            defaultValue={old?.shift}
            placeholder="6:00 a. m. a 2:00 p. m."
            maxLength={100}
            autoComplete="off"
          />
        </label>
        <Choice
          name="place"
          label="Lugar"
          names={accidentPlaces}
          value={place}
          onChange={setPlace}
        />
        <label>
          Lugar exacto
          <input
            name="where"
            defaultValue={old?.where}
            placeholder="Bodega 2, junto al andén"
            minLength={3}
            maxLength={300}
            autoComplete="off"
            required
          />
        </label>
        {place === 'commute' && (
          <label>
            De dónde venía, hacia dónde iba y si se desvió
            <textarea name="route" rows={2} defaultValue={old?.route} maxLength={500} required />
          </label>
        )}

        <h2>Qué pasó</h2>
        <label>
          ¿Qué estaba haciendo?
          <textarea
            name="activity"
            rows={2}
            defaultValue={old?.activity}
            minLength={3}
            maxLength={3000}
            required
          />
        </label>
        <label>
          ¿Cómo ocurrió y qué lo provocó?
          <textarea
            name="story"
            rows={4}
            defaultValue={old?.story}
            placeholder="Si levantaba algo, cuánto pesaba. Si se cayó, desde qué altura."
            minLength={3}
            maxLength={3000}
            required
          />
        </label>
        <Choice
          name="equipment"
          label="¿Usaba su equipo de protección?"
          names={equipmentUse}
          initial={old?.equipment}
        />

        {hurt && (
          <>
            <h2>La lesión</h2>
            <Choice
              name="form"
              label="Forma del accidente"
              names={accidentForms}
              initial={old?.injury?.form}
            />
            <Choice
              name="agent"
              label="¿Qué lo causó?"
              names={accidentAgents}
              initial={old?.injury?.agent}
            />
            <Choice
              name="trauma"
              label="Tipo de lesión"
              names={accidentTraumas}
              initial={old?.injury?.trauma}
            />
            <fieldset className="body-parts">
              <legend>Partes del cuerpo</legend>
              {Object.entries(bodyParts).map(([key, name]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    name="bodyParts"
                    value={key}
                    defaultChecked={old?.injury?.bodyParts.some((one) => one === key)}
                  />
                  {name}
                </label>
              ))}
            </fieldset>
            <label>
              Detalle, y de qué lado (opcional)
              <textarea
                name="detail"
                rows={2}
                defaultValue={old?.injury?.detail}
                maxLength={1000}
              />
            </label>
            <label>
              Primeros auxilios y adónde se llevó (opcional)
              <textarea
                name="firstAid"
                rows={2}
                defaultValue={old?.injury?.firstAid}
                maxLength={1000}
              />
            </label>
            <label className="accept">
              <input type="checkbox" name="fatal" defaultChecked={old?.injury?.fatal} />
              <span>La persona falleció</span>
            </label>
          </>
        )}

        <h2>Quién lo vio</h2>
        {witnesses.map((one, i) => (
          <div className="stack" key={i}>
            <div className="pair">
              <label>
                Nombre
                <input
                  value={one.name}
                  minLength={3}
                  maxLength={120}
                  autoComplete="off"
                  onChange={(event) => {
                    setWitnesses(witnesses.with(i, { ...one, name: event.target.value }));
                  }}
                />
              </label>
              <label>
                Teléfono o correo
                <input
                  value={one.contact}
                  maxLength={200}
                  autoComplete="off"
                  onChange={(event) => {
                    setWitnesses(witnesses.with(i, { ...one, contact: event.target.value }));
                  }}
                />
              </label>
            </div>
          </div>
        ))}
        {witnesses.length < 10 && (
          <button
            type="button"
            className="pill gray"
            onClick={() => {
              setWitnesses([...witnesses, { name: '', contact: '' }]);
            }}
          >
            Agregar un testigo
          </button>
        )}
      </Form>
    </FormPage>
  );
}

interface ChoiceProps<T extends string> {
  name: string;
  label: string;
  names: Record<T, string>;
  initial?: T | undefined;
  value?: T;
  onChange?: (value: T) => void;
}

/** One from a list. It keeps its own value unless someone else needs it. */
function Choice<T extends string>({
  name,
  label,
  names,
  initial,
  value,
  onChange,
}: ChoiceProps<T>) {
  const chosen =
    value === undefined
      ? { defaultValue: initial ?? '' }
      : {
          value,
          onChange: (event: { target: { value: string } }) => {
            onChange?.(event.target.value as T);
          },
        };
  return (
    <label>
      {label}
      <select name={name} required {...chosen}>
        <option value="" disabled>
          Elegí una
        </option>
        {(Object.keys(names) as T[]).map((key) => (
          <option key={key} value={key}>
            {names[key]}
          </option>
        ))}
      </select>
    </label>
  );
}
