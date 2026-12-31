import {
  type Catalog,
  catalogSchema,
  coursesSchema,
  librarySchema,
  createdSchema,
  phonesSchema,
  type Equipment,
  type Picture,
  pictureSchema,
  sizeKindOf,
  sizeNames,
  stationStateSchema,
  usualSizes,
} from '@radarepp/schema';
import { Fragment, type ReactNode, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { AccountSection, useAccount } from './Account.js';
import { download, explainError, send, useData } from './api.js';
import { AccountCopies } from './AccountCopies.js';
import { Banner } from './Banner.js';
import { CourseList } from './CourseSettings.js';
import { QrCode } from './Badge.js';
import { field, Form } from './Form.js';
import { Incidents } from './Incidents.js';
import { PictureInput } from './pictures.js';
import { Phones } from './Phones.js';
import { StationForm } from './StationForm.js';
import { AccountManagers } from './Managers.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';
import { Icon, Sign } from './signs.js';
import { addressAt } from './base.js';

const topics = [
  { key: 'puestos', name: 'Puestos', icon: 'vest' },
  { key: 'equipo', name: 'Equipo de protección', icon: 'helmet' },
  { key: 'induccion', name: 'Inducción y cursos', icon: 'document' },
  { key: 'perfil', name: 'Perfil de los usuarios', icon: 'badge' },
  { key: 'porteria', name: 'Celulares de portería', icon: 'phone' },
  { key: 'estacion', name: 'Estación RADAR', icon: 'barrier' },
  { key: 'administradores', name: 'Administradores', icon: 'person' },
  { key: 'incidentes', name: 'Incidentes con los datos', icon: 'message' },
  { key: 'copia', name: 'Copia de todos los datos', icon: 'document' },
  { key: 'cuenta', name: 'Tu cuenta', icon: 'lock' },
] as const;
/** What it is about, over the first topic of each group. */
const groups: Partial<Record<Topic, string>> = {
  puestos: 'Tu gente',
  porteria: 'La entrada',
  administradores: 'La cuenta',
};
type Topic = (typeof topics)[number]['key'];

/** A phone shows the list, and then one topic. A computer shows both, side by side. */
export function Settings() {
  const { section } = useParams();
  const { me, onSignOut } = useAccount();
  const catalog = useData(catalogSchema, '/catalog');
  const courses = useData(coursesSchema, '/courses');
  const library = useData(librarySchema, '/library');
  const phones = useData(phonesSchema, '/gate-phones');
  const station = useData(stationStateSchema, '/station-settings');
  const checked = pictureSchema.options.filter((picture) => station.data?.checks[picture]);
  const shown = topics.find(({ key }) => key === (section ?? 'puestos'))?.key;
  if (!shown) return <Navigate to="/ajustes" replace />;

  const summaries: Record<Topic, ReactNode> = {
    puestos: catalog.data && <PositionsSummary catalog={catalog.data} />,
    equipo: catalog.data && count(catalog.data.equipment.length, 'tipo', 'tipos'),
    induccion:
      courses.data &&
      (courses.data.courses.some((one) => one.audience === 'plant') ? (
        `Inducción lista. Cursos en uso: ${courses.data.extra.length}`
      ) : (
        <span className="bad">Sin crear</span>
      )),
    perfil: 'Dirección para entrar',
    porteria: phones.data && count(phones.data.phones.length, 'celular', 'celulares'),
    estacion: station.data && count(checked.length, 'equipo por revisar', 'equipos por revisar'),
    administradores: 'Quién entra y qué puede hacer',
    incidentes: 'Qué hacer y a quién avisar',
    copia: 'Descargar todo lo que guarda la cuenta',
    cuenta: `Segundo paso ${me.secondStep ? 'encendido' : 'apagado'}`,
  };
  const contents: Record<Topic, () => ReactNode> = {
    puestos: () =>
      catalog.data ? (
        <Positions catalog={catalog.data} />
      ) : (
        <Waiting error={catalog.error} onRetry={catalog.reload} />
      ),
    equipo: () =>
      catalog.data ? (
        <Equipment catalog={catalog.data} />
      ) : (
        <Waiting error={catalog.error} onRetry={catalog.reload} />
      ),
    induccion: () =>
      courses.data && library.data ? (
        <CourseList {...courses.data} library={library.data.courses} />
      ) : (
        <Waiting
          error={courses.error ?? library.error}
          onRetry={courses.error ? courses.reload : library.reload}
        />
      ),
    perfil: () => <WorkersAddress />,
    porteria: () =>
      phones.data ? (
        <Phones data={phones.data} reload={phones.reload} />
      ) : (
        <Waiting error={phones.error} onRetry={phones.reload} />
      ),
    estacion: () =>
      station.data && catalog.data ? (
        <StationForm settings={station.data} catalog={catalog.data} reload={station.reload} />
      ) : (
        <Waiting
          error={station.error ?? catalog.error}
          onRetry={station.error ? station.reload : catalog.reload}
        />
      ),
    administradores: () => <AccountManagers />,
    incidentes: () => <Incidents />,
    copia: () => <AccountCopies />,
    cuenta: () => <AccountSection />,
  };

  return (
    <Shell wide>
      <Banner title="Ajustes" drawing="controls">
        {me.company.name}
      </Banner>
      <div className={`settings ${section ? 'inside' : ''}`}>
        <div className="topics">
          <nav aria-label="Ajustes">
            {topics.map(({ key, name, icon }) => (
              <Fragment key={key}>
                {groups[key] && <h2>{groups[key]}</h2>}
                <Link
                  className="line"
                  to={`/ajustes/${key}`}
                  aria-current={key === shown ? 'page' : undefined}
                >
                  <Icon name={icon} />
                  <span className="grow">
                    <b>{name}</b>
                    <small>{summaries[key]}</small>
                  </span>
                  <Next />
                </Link>
              </Fragment>
            ))}
          </nav>
          <div className="phone-only">
            <button className="pill gray" onClick={onSignOut}>
              Cerrar sesión
            </button>
          </div>
        </div>
        <div className="topic">
          <div className="phone-only">
            <Back to="/ajustes" />
          </div>
          {contents[shown]()}
        </div>
      </div>
    </Shell>
  );
}

/** For someone who already has a PIN and changes phone. */
function WorkersAddress() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const address = addressAt('/perfil');

  async function take() {
    setBusy(true);
    setMessage('Preparando el afiche…');
    try {
      await download('/reports/poster');
      setMessage('');
    } catch (problem) {
      setMessage(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stack">
      <h2>Perfil de los usuarios</h2>
      <p>
        Con este código entran a su carné y sus cursos. Descargá el afiche y pegalo donde todos lo
        vean. Cada persona escribe su cédula y crea su PIN. Si no está en tu lista, pide su acceso y
        vos lo aprobás en <Link to="/personal/unirse">Quieren unirse</Link>.
      </p>
      <div className="pairing">
        <QrCode code={address} alt="Código para entrar al perfil" />
      </div>
      <button className="pill main" disabled={busy} onClick={() => void take()}>
        Descargar el afiche en PDF
      </button>
      <button
        className="pill gray"
        onClick={() => {
          navigator.clipboard.writeText(address).then(
            () => {
              setMessage('Copiado.');
            },
            () => {
              setMessage('No se pudo copiar.');
            },
          );
        }}
      >
        Copiar la dirección
      </button>
      <p role="status">{message}</p>
    </section>
  );
}

const count = (total: number, one: string, many: string) =>
  total === 0 ? 'Ninguno' : `${total} ${total === 1 ? one : many}`;

function PositionsSummary({ catalog }: { catalog: Catalog }) {
  const empty = catalog.positions.filter((one) => one.equipmentIds.length === 0).length;
  return (
    <>
      {count(catalog.positions.length, 'puesto', 'puestos')}
      {empty > 0 && <span className="bad">, {empty} sin equipo</span>}
    </>
  );
}

function Positions({ catalog }: { catalog: Catalog }) {
  return (
    <section>
      <div className="row spread">
        <h2>Puestos</h2>
        <Link className="pill main" to="/ajustes/puestos/nuevo">
          Agregar
        </Link>
      </div>
      <p className="muted">El puesto de cada persona decide qué equipo y qué cursos se le piden.</p>
      {catalog.equipment.length === 0 && (
        <Link className="pill gray" to="/ajustes/equipo">
          Primero agregá el equipo
        </Link>
      )}
      <ul className="list">
        {catalog.positions.map((position) => {
          const items = catalog.equipment.filter(({ id }) => position.equipmentIds.includes(id));
          return (
            <li key={position.id}>
              <Link className="line" to={`/ajustes/puestos/${position.id}`}>
                <span className="grow">
                  <b>{position.name}</b>
                  {items.length > 0 ? (
                    <small>{items.map(({ name }) => name).join(', ')}</small>
                  ) : (
                    <small className="bad">Sin equipo: no se sabe qué pedirle</small>
                  )}
                </span>
                <span className="wears">
                  {items.map(({ id, picture }) => (
                    <Sign key={id} tone="do" show={picture} size={34} />
                  ))}
                </span>
                <Next />
              </Link>
            </li>
          );
        })}
        {catalog.positions.length === 0 && <li className="line">Todavía no hay puestos.</li>}
      </ul>
    </section>
  );
}

function Equipment({ catalog }: { catalog: Catalog }) {
  return (
    <section>
      <div className="row spread">
        <h2>Equipo de protección</h2>
        <Link className="pill main" to="/ajustes/equipo/nuevo">
          Agregar
        </Link>
      </div>
      <p className="muted">Lo que se entrega, y cada cuánto toca cambiarlo.</p>
      <ul className="list">
        {catalog.equipment.map((item) => (
          <li key={item.id}>
            <Link className="line" to={`/ajustes/equipo/${item.id}`}>
              <Sign tone="do" show={item.picture} size={46} />
              <span className="grow">
                <b>{item.name}</b>
                <small>
                  Se cambia cada {item.lifeDays} días{item.sized && '. Se pide por talla'}
                </small>
              </span>
              <Next />
            </Link>
          </li>
        ))}
        {catalog.equipment.length === 0 && <li className="line">Todavía no hay equipo.</li>}
      </ul>
    </section>
  );
}

/** Says that the line opens something. */
export const Next = () => (
  <span className="next">
    <Icon name="back" size={20} />
  </span>
);

/** Loads the catalog and opens the thing in the address, or an empty form for a new one. */
function useEditing(back: string) {
  const { id } = useParams();
  const navigate = useNavigate();
  const loaded = useData(catalogSchema, '/catalog');
  const save = async (path: string, input: unknown) => {
    try {
      await send(id ? `${path}/${id}` : path, input, id ? 'PUT' : 'POST');
      await navigate(back);
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };
  return { ...loaded, id, save };
}

export function PositionForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: catalog, error, reload } = useData(catalogSchema, '/catalog');
  const { data: courses, error: coursesError } = useData(coursesSchema, '/courses');
  /** Once created, trying again changes it instead of adding another. */
  const saved = useRef(id);

  async function save(data: FormData) {
    const input = { name: field(data, 'name'), equipmentIds: data.getAll('equipment') };
    try {
      if (saved.current) await send(`/positions/${saved.current}`, input, 'PUT');
      else {
        const response = await send('/positions', input);
        saved.current = createdSchema.parse(await response.json()).id;
      }
      const courseIds = data.getAll('course');
      await send(`/positions/${saved.current}/courses`, { courseIds }, 'PUT');
      await navigate('/ajustes/puestos');
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  }

  if (!catalog || !courses) {
    return (
      <Shell>
        <Back to="/ajustes/puestos" />
        <Waiting error={error ?? coursesError} onRetry={reload} />
      </Shell>
    );
  }
  const position = catalog.positions.find((one) => one.id === id);
  // Those of the whole plant are already asked for in every position.
  const byPosition = courses.extra.filter((course) => !course.everyone);
  return (
    <FormPage
      back="/ajustes/puestos"
      title={id ? 'Editar el puesto' : 'Agregar un puesto'}
      hint="Lo que marqués aquí se le pide a cada persona de este puesto."
    >
      <Form action="Guardar" onSubmit={save}>
        <label>
          Nombre del puesto
          <input name="name" defaultValue={position?.name} maxLength={80} required />
        </label>
        <fieldset className="choices">
          <legend>¿Qué equipo necesita?</legend>
          <ul>
            {catalog.equipment.map((item) => (
              <li key={item.id}>
                <label>
                  <Sign tone="do" show={item.picture} size={46} />
                  <b>{item.name}</b>
                  <input
                    type="checkbox"
                    name="equipment"
                    value={item.id}
                    defaultChecked={position?.equipmentIds.includes(item.id)}
                  />
                </label>
              </li>
            ))}
            {catalog.equipment.length === 0 && <li>Todavía no hay equipo.</li>}
          </ul>
        </fieldset>
        {byPosition.length > 0 && (
          <fieldset className="choices">
            <legend>¿Qué cursos necesita, además de la inducción?</legend>
            <ul>
              {byPosition.map((course) => (
                <li key={course.id}>
                  <label>
                    <b>{course.name}</b>
                    <input
                      type="checkbox"
                      name="course"
                      value={course.id}
                      defaultChecked={id !== undefined && course.positionIds.includes(id)}
                    />
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
      </Form>
    </FormPage>
  );
}

export function EquipmentForm() {
  const { data: catalog, error, reload, id, save } = useEditing('/ajustes/equipo');
  if (!catalog) {
    return (
      <Shell>
        <Back to="/ajustes/equipo" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const item = catalog.equipment.find((one) => one.id === id);
  return (
    <FormPage
      back="/ajustes/equipo"
      title={id ? 'Editar el equipo' : 'Agregar equipo'}
      hint="Los consejos salen en la pantalla cuando lo entregás."
    >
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
        <EquipmentKind item={item} />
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
        <label>
          Qué hacer, al entregarlo
          <input name="doTip" defaultValue={item?.doTip} maxLength={160} />
        </label>
        <label>
          Qué no hacer
          <input name="dontTip" defaultValue={item?.dontTip} maxLength={160} />
        </label>
      </Form>
    </FormPage>
  );
}

/** Choosing what it is also says if it is bought by size. */
function EquipmentKind({ item }: { item: Equipment | undefined }) {
  const [picture, setPicture] = useState<Picture>(item?.picture ?? 'helmet');
  const [sized, setSized] = useState(item?.sized ?? false);
  const kind = sizeKindOf({ picture, sized: true }) ?? 'clothes';
  return (
    <>
      <PictureInput
        title="¿Qué es?"
        name="picture"
        value={picture}
        onChange={(next) => {
          setPicture(next);
          setSized(next in usualSizes);
        }}
      />
      <label className="line">
        <span className="grow">
          Se pide por talla
          <small>
            Usa la talla de {sizeNames[kind]} de cada persona. En los pedidos sale cuánto comprar de
            cada una.
          </small>
        </span>
        <input
          name="sized"
          type="checkbox"
          checked={sized}
          onChange={(event) => {
            setSized(event.target.checked);
          }}
        />
      </label>
    </>
  );
}
