import {
  type Assignment,
  type Catalog,
  catalogSchema,
  type Course,
  type Courses,
  coursesSchema,
  createdSchema,
  type ExtraCourse,
  type LibraryCourse,
  librarySchema,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { Confirm } from './Confirm.js';
import { Course as Preview } from './Course.js';
import { field, Form } from './Form.js';
import { Next } from './Settings.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';

const describe = ({ content: { lessons, questions, validDays } }: Pick<Course, 'content'>) =>
  `Lecciones: ${lessons.length}. Preguntas: ${questions.length}. Vale ${validDays} días.`;

const whoTakes = ({ everyone, positionIds, required }: ExtraCourse) =>
  `${required ? 'Obligatorio para entrar' : 'No detiene el ingreso'}. ${
    everyone ? 'Toda la planta' : `Puestos: ${positionIds.length}`
  }.`;

/** The inductions, the library, and the other courses of the plant. */
export function CourseList({ courses, extra, library }: Courses & { library: LibraryCourse[] }) {
  const plant = courses.find((one) => one.audience === 'plant');
  const contractor = courses.find((one) => one.audience === 'contractor');
  const own = extra.filter((one) => !one.library);
  return (
    <section>
      <h2>Inducción</h2>
      <p className="muted">La hace todo el mundo en su celular. Sin ella nadie pasa.</p>
      <ul className="list">
        <li>
          <Link className="line" to="/ajustes/induccion/planta">
            <span className="grow">
              <b>De la planta</b>
              {plant ? <small>{describe(plant)}</small> : <small className="bad">Sin crear</small>}
            </span>
            <Next />
          </Link>
        </li>
        <li>
          <Link className="line" to="/ajustes/induccion/contratistas">
            <span className="grow">
              <b>De contratistas</b>
              <small>{contractor ? describe(contractor) : 'Hacen la misma de la planta'}</small>
            </span>
            <Next />
          </Link>
        </li>
      </ul>
      <h2 className="second">Biblioteca de RadarEPP</h2>
      <p className="muted">
        Cursos completos, con dibujos, voz y examen. Vos solo elegís quién los hace.
      </p>
      <ul className="list">
        {library.map(({ key, name }) => {
          const chosen = extra.find((one) => one.library === key);
          return (
            <li key={key}>
              <Link className="line" to={`/ajustes/biblioteca/${key}`}>
                <span className="grow">
                  <b>{name}</b>
                  <small>{chosen ? whoTakes(chosen) : 'Sin asignar'}</small>
                </span>
                <Next />
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="row spread second">
        <h2>Cursos de tu planta</h2>
        <Link className="pill main" to="/ajustes/cursos/nuevo">
          Crear
        </Link>
      </div>
      <p className="muted">
        Los escribís vos, para lo que es solo de tu planta: conocer el lugar o usar una máquina en
        especial.
      </p>
      <ul className="list">
        {own.map((course) => (
          <li key={course.id}>
            <Link className="line" to={`/ajustes/cursos/${course.id}`}>
              <span className="grow">
                <b>{course.name}</b>
                {course.published ? (
                  <small>
                    {whoTakes(course)} {describe(course.published)}
                  </small>
                ) : (
                  <small className="bad">Sin publicar: nadie lo ve todavía</small>
                )}
              </span>
              <Next />
            </Link>
          </li>
        ))}
        {own.length === 0 && <li className="line">Todavía no hay cursos de tu planta.</li>}
      </ul>
    </section>
  );
}

/** Its name, if it stops someone, and which positions need it. What it teaches is in the editor. */
export function CourseDetails() {
  const { id } = useParams();
  const { data, error, reload } = useData(coursesSchema, '/courses');
  const { data: catalog, error: catalogError } = useData(catalogSchema, '/catalog');
  const course = data?.extra.find((one) => one.id === id && !one.library);
  if (!data || !catalog || (id && !course)) {
    return (
      <Shell>
        <Back to="/ajustes/induccion" />
        <Waiting
          error={error ?? catalogError ?? (data && 'Ese curso ya no existe.')}
          onRetry={reload}
        />
      </Shell>
    );
  }
  return <Details course={course} catalog={catalog} />;
}

function Details({ course, catalog }: { course: ExtraCourse | undefined; catalog: Catalog }) {
  const navigate = useNavigate();

  async function save(data: FormData) {
    const input = {
      name: field(data, 'name'),
      ...assignment(data),
    };
    try {
      if (course) {
        await send(`/courses/${course.id}/details`, input, 'PUT');
        await navigate('/ajustes/induccion');
      } else {
        const response = await send('/courses', input);
        const { id } = createdSchema.parse(await response.json());
        await navigate(`/ajustes/cursos/${id}/contenido`);
      }
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  }

  return (
    <FormPage
      back="/ajustes/induccion"
      title={course ? 'Editar el curso' : 'Crear un curso'}
      hint={
        course
          ? 'Quien ya lo pasó conserva su fecha.'
          : 'Primero decí quién lo hace. Después escribís las lecciones y el examen.'
      }
    >
      <div className="stack">
        {course && (
          <Link className="pill gray" to={`/ajustes/cursos/${course.id}/contenido`}>
            {course.published ? 'Editar lecciones y examen' : 'Escribir lecciones y examen'}
          </Link>
        )}
        <Form action={course ? 'Guardar' : 'Seguir con las lecciones'} onSubmit={save}>
          <label>
            Nombre del curso
            <input name="name" defaultValue={course?.name} maxLength={80} required />
          </label>
          <AssignmentFields course={course} catalog={catalog} />
        </Form>
        {course && <Remove course={course} />}
      </div>
    </FormPage>
  );
}

const assignment = (data: FormData): Assignment => ({
  required: data.has('required'),
  everyone: data.get('who') === 'everyone',
  positionIds: data.getAll('position').map(String),
});

interface AssignmentProps {
  course: ExtraCourse | undefined;
  catalog: Catalog;
  /** What is marked at first. */
  forEveryone?: boolean;
}

/** Who takes it, and if it stops them at the gate. */
function AssignmentFields({ course, catalog, forEveryone = false }: AssignmentProps) {
  const [everyone, setEveryone] = useState(course?.everyone ?? forEveryone);
  return (
    <>
      <fieldset className="choices">
        <legend>¿Quién lo hace?</legend>
        <ul>
          <li>
            <label>
              <b>
                Toda la planta<small>También los contratistas</small>
              </b>
              <input
                type="radio"
                name="who"
                value="everyone"
                checked={everyone}
                onChange={() => {
                  setEveryone(true);
                }}
              />
            </label>
          </li>
          <li>
            <label>
              <b>Solo algunos puestos</b>
              <input
                type="radio"
                name="who"
                value="positions"
                checked={!everyone}
                onChange={() => {
                  setEveryone(false);
                }}
              />
            </label>
          </li>
        </ul>
      </fieldset>
      {!everyone && (
        <fieldset className="choices">
          <legend>¿Qué puestos lo necesitan?</legend>
          <ul>
            {catalog.positions.map((position) => (
              <li key={position.id}>
                <label>
                  <b>{position.name}</b>
                  <input
                    type="checkbox"
                    name="position"
                    value={position.id}
                    defaultChecked={course?.positionIds.includes(position.id)}
                  />
                </label>
              </li>
            ))}
            {catalog.positions.length === 0 && <li>Todavía no hay puestos.</li>}
          </ul>
          <small>Para una sola persona, asignáselo en su expediente.</small>
        </fieldset>
      )}
      <label className="line">
        <span className="grow">
          Obligatorio para entrar
          <small>
            Si está marcado, quien no lo tenga al día no pasa en la portería. Si no, solo le sale
            pendiente.
          </small>
        </span>
        <input name="required" type="checkbox" defaultChecked={course?.required} />
      </label>
    </>
  );
}

function Remove({ course }: { course: ExtraCourse }) {
  const navigate = useNavigate();
  const [removing, setRemoving] = useState(false);
  const [message, setMessage] = useState('');
  return (
    <>
      {removing ? (
        <Confirm
          question="Ya no se le pide a nadie. Los exámenes hechos se conservan en cada historial."
          action="Quitar el curso"
          onCancel={() => {
            setRemoving(false);
          }}
          onConfirm={async () => {
            try {
              await send(`/courses/${course.id}`, undefined, 'DELETE');
              await navigate('/ajustes/induccion');
            } catch (problem) {
              setRemoving(false);
              setMessage(explainError(problem));
            }
          }}
        />
      ) : (
        <button
          className="link"
          onClick={() => {
            setRemoving(true);
          }}
        >
          Quitar este curso
        </button>
      )}
      <p className="error" role="alert">
        {message}
      </p>
    </>
  );
}

/** One of the library: it is seen whole and assigned, never edited. */
export function LibraryCoursePage() {
  const { key } = useParams();
  const library = useData(librarySchema, '/library');
  const courses = useData(coursesSchema, '/courses');
  const catalog = useData(catalogSchema, '/catalog');
  const found = library.data?.courses.find((one) => one.key === key);
  if (!found || !courses.data || !catalog.data) {
    const failed = [library, courses, catalog].find((one) => one.error);
    return (
      <Shell>
        <Back to="/ajustes/induccion" />
        <Waiting
          error={failed?.error ?? (library.data && !found ? 'Ese curso ya no existe.' : undefined)}
          onRetry={(failed ?? library).reload}
        />
      </Shell>
    );
  }
  const chosen = courses.data.extra.find((one) => one.library === key);
  return <Assign ready={found} course={chosen} catalog={catalog.data} />;
}

interface AssignProps {
  ready: LibraryCourse;
  /** Once the plant uses it. */
  course: ExtraCourse | undefined;
  catalog: Catalog;
}

function Assign({ ready: { key, name, about, content }, course, catalog }: AssignProps) {
  const navigate = useNavigate();
  const [looking, setLooking] = useState(false);
  if (looking) {
    return (
      <Preview
        course={content}
        name={name}
        onClose={() => {
          setLooking(false);
        }}
      />
    );
  }
  return (
    <FormPage back="/ajustes/induccion" title={name} hint={about}>
      <div className="stack">
        <p className="muted">
          {describe({ content })} Se pasa con {content.minCorrect} respuestas buenas; quien no pasa,
          repite el examen.
        </p>
        <button
          className="pill gray"
          onClick={() => {
            setLooking(true);
          }}
        >
          Ver el curso
        </button>
        <Form
          action={course ? 'Guardar' : 'Asignar'}
          onSubmit={async (data) => {
            try {
              await send(`/library/${key}`, assignment(data), 'PUT');
              await navigate('/ajustes/induccion');
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <AssignmentFields course={course} catalog={catalog} forEveryone />
        </Form>
        {course && <Remove course={course} />}
      </div>
    </FormPage>
  );
}
