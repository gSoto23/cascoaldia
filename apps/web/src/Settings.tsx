import {
  type Catalog,
  catalogSchema,
  coursesSchema,
  type Me,
  type Picture,
  pictureSchema,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { auth } from './access.js';
import { explainError, send, useData } from './api.js';
import { field, Form } from './Form.js';
import { Phones } from './Phones.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Icon, Sign } from './signs.js';

export function Settings({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const { data: catalog, error, reload } = useData(catalogSchema, '/catalog');

  return (
    <Shell wide>
      <h1>Ajustes</h1>
      <div className="sections">
        {catalog ? <CatalogLists catalog={catalog} /> : <Waiting error={error} onRetry={reload} />}
        <Courses />
        <Phones />
        <Account me={me} onSignOut={onSignOut} />
      </div>
    </Shell>
  );
}

function CatalogLists({ catalog }: { catalog: Catalog }) {
  const names = (ids: string[]) =>
    catalog.equipment
      .filter((item) => ids.includes(item.id))
      .map((item) => item.name)
      .join(', ');
  return (
    <>
      <section>
        <div className="row spread">
          <h2>Puestos</h2>
          <Link className="link" to="/ajustes/puestos/nuevo">
            Agregar
          </Link>
        </div>
        <ul className="list">
          {catalog.positions.map((position) => (
            <li key={position.id}>
              <Link className="line" to={`/ajustes/puestos/${position.id}`}>
                <span className="grow">
                  <b>{position.name}</b>
                  {position.equipmentIds.length > 0 ? (
                    <small>{names(position.equipmentIds)}</small>
                  ) : (
                    <small className="bad">Sin equipo</small>
                  )}
                </span>
                <Next />
              </Link>
            </li>
          ))}
          {catalog.positions.length === 0 && <li className="line">Todavía no hay puestos.</li>}
        </ul>
      </section>
      <section>
        <div className="row spread">
          <h2>Equipo de protección</h2>
          <Link className="link" to="/ajustes/equipo/nuevo">
            Agregar
          </Link>
        </div>
        <ul className="list">
          {catalog.equipment.map((item) => (
            <li key={item.id}>
              <Link className="line" to={`/ajustes/equipo/${item.id}`}>
                <Sign tone="do" show={item.picture} size={46} />
                <span className="grow">
                  <b>{item.name}</b>
                  <small>Se cambia cada {item.lifeDays} días</small>
                </span>
                <Next />
              </Link>
            </li>
          ))}
          {catalog.equipment.length === 0 && <li className="line">Todavía no hay equipo.</li>}
        </ul>
      </section>
    </>
  );
}

function Courses() {
  const { data } = useData(coursesSchema, '/courses');
  if (!data) return null;
  const describe = (audience: 'plant' | 'contractor') => {
    const course = data.courses.find((one) => one.audience === audience);
    if (!course) return undefined;
    const { lessons, questions, validDays } = course.content;
    return `Lecciones: ${lessons.length}. Preguntas: ${questions.length}. Vale ${validDays} días.`;
  };
  const plant = describe('plant');
  return (
    <section>
      <h2>Inducción</h2>
      <ul className="list">
        <li>
          <Link className="line" to="/ajustes/induccion/planta">
            <span className="grow">
              <b>De la planta</b>
              {plant ? <small>{plant}</small> : <small className="bad">Sin crear</small>}
            </span>
            <Next />
          </Link>
        </li>
        <li>
          <Link className="line" to="/ajustes/induccion/contratistas">
            <span className="grow">
              <b>De contratistas</b>
              <small>{describe('contractor') ?? 'Hacen la misma de la planta'}</small>
            </span>
            <Next />
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** Says that the line opens something. */
const Next = () => (
  <span className="next">
    <Icon name="back" size={20} />
  </span>
);

function Account({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const [message, setMessage] = useState('');

  async function closeOthers() {
    const { error } = await auth.revokeOtherSessions();
    setMessage(error ? 'No se pudo. Intentá de nuevo.' : 'Listo: solo queda abierta esta sesión.');
  }

  return (
    <section>
      <h2>Tu cuenta</h2>
      <ul className="list">
        <li className="line">
          <span className="grow">
            <b>{me.name}</b>
            <small>{me.email}</small>
            <small>{me.company.name}</small>
          </span>
        </li>
        <li>
          <Link className="line" to="/ajustes/segundo-paso">
            <span className="grow">
              <b>Segundo paso: {me.secondStep ? 'encendido' : 'apagado'}</b>
              <small>
                {me.secondStep
                  ? 'Al entrar con tu contraseña se te pide un código de tu celular.'
                  : 'Es opcional. Si alguien consigue tu contraseña, sin tu celular no entra.'}
              </small>
            </span>
            <span className="act">{me.secondStep ? 'Apagarlo' : 'Encenderlo'}</span>
          </Link>
        </li>
        <li className="line">
          <span className="grow">
            <b>Otros celulares y computadoras</b>
            <small role="status">{message || '¿Dejaste tu cuenta abierta en otro lado?'}</small>
          </span>
          <button className="link" onClick={() => void closeOthers()}>
            Cerrar sesiones
          </button>
        </li>
      </ul>
      <button className="pill" onClick={onSignOut}>
        Salir
      </button>
    </section>
  );
}

/** Loads the catalog and opens the thing in the address, or an empty form for a new one. */
function useEditing() {
  const { id } = useParams();
  const navigate = useNavigate();
  const loaded = useData(catalogSchema, '/catalog');
  const save = async (path: string, input: unknown) => {
    try {
      await send(id ? `${path}/${id}` : path, input, id ? 'PUT' : 'POST');
      await navigate('/ajustes');
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };
  return { ...loaded, id, save };
}

export function PositionForm() {
  const { data: catalog, error, reload, id, save } = useEditing();
  if (!catalog) {
    return (
      <Shell>
        <Back to="/ajustes" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const position = catalog.positions.find((one) => one.id === id);
  return (
    <Shell>
      <Back to="/ajustes" />
      <h1>{id ? 'Editar el puesto' : 'Agregar un puesto'}</h1>
      <Form
        action="Guardar"
        onSubmit={(data) =>
          save('/positions', { name: field(data, 'name'), equipmentIds: data.getAll('equipment') })
        }
      >
        <label>
          Nombre del puesto
          <input name="name" defaultValue={position?.name} maxLength={80} required />
        </label>
        <fieldset>
          <legend>¿Qué equipo necesita?</legend>
          <ul className="list">
            {catalog.equipment.map((item) => (
              <li key={item.id}>
                <label className="line">
                  <Sign tone="do" show={item.picture} size={46} />
                  <b className="grow">{item.name}</b>
                  <input
                    type="checkbox"
                    name="equipment"
                    value={item.id}
                    defaultChecked={position?.equipmentIds.includes(item.id)}
                  />
                </label>
              </li>
            ))}
            {catalog.equipment.length === 0 && <li className="line">Todavía no hay equipo.</li>}
          </ul>
        </fieldset>
      </Form>
    </Shell>
  );
}

export const pictureNames: Record<Picture, string> = {
  helmet: 'Casco',
  glasses: 'Lentes',
  gloves: 'Guantes',
  shoes: 'Zapatos',
  earplugs: 'Tapones',
  vest: 'Chaleco',
  other: 'Otro',
};

export function EquipmentForm() {
  const { data: catalog, error, reload, id, save } = useEditing();
  if (!catalog) {
    return (
      <Shell>
        <Back to="/ajustes" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const item = catalog.equipment.find((one) => one.id === id);
  return (
    <Shell>
      <Back to="/ajustes" />
      <h1>{id ? 'Editar el equipo' : 'Agregar equipo'}</h1>
      <Form
        action="Guardar"
        onSubmit={(data) =>
          save('/equipment', {
            name: field(data, 'name'),
            picture: field(data, 'picture'),
            lifeDays: Number(field(data, 'lifeDays')),
            sized: data.has('sized'),
            doTip: field(data, 'doTip'),
            dontTip: field(data, 'dontTip'),
          })
        }
      >
        <label>
          Nombre
          <input name="name" defaultValue={item?.name} maxLength={80} required />
        </label>
        <fieldset>
          <legend>Dibujo</legend>
          <div className="pictures">
            {pictureSchema.options.map((picture) => (
              <label key={picture}>
                <input
                  type="radio"
                  name="picture"
                  value={picture}
                  defaultChecked={picture === (item?.picture ?? 'helmet')}
                />
                <Sign tone="do" show={picture} size={62} />
                {pictureNames[picture]}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          ¿Cada cuántos días se cambia?
          <input
            name="lifeDays"
            type="number"
            inputMode="numeric"
            min={1}
            max={3650}
            defaultValue={item?.lifeDays}
            aria-describedby="life-help"
            required
          />
          <small id="life-help">Las entregas ya firmadas conservan su fecha.</small>
        </label>
        <label className="line">
          <span className="grow">
            Se pide por talla
            <small>En los pedidos sale cuánto comprar de cada una.</small>
          </span>
          <input name="sized" type="checkbox" defaultChecked={item?.sized} />
        </label>
        <label>
          Qué hacer, al entregarlo
          <input name="doTip" defaultValue={item?.doTip} maxLength={160} />
        </label>
        <label>
          Qué no hacer
          <input name="dontTip" defaultValue={item?.dontTip} maxLength={160} />
        </label>
      </Form>
    </Shell>
  );
}
