import {
  type Catalog,
  catalogSchema,
  type Course,
  type Courses,
  coursesSchema,
  createdSchema,
  type ExtraCourse,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { Confirm } from './Confirm.js';
import { field, Form } from './Form.js';
import { Next } from './Settings.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';

const describe = ({ content: { lessons, questions, validDays } }: Pick<Course, 'content'>) =>
  `Lecciones: ${lessons.length}. Preguntas: ${questions.length}. Vale ${validDays} días.`;

/** The inductions, and the other courses of the plant. */
export function CourseList({ courses, extra }: Courses) {
  const plant = courses.find((one) => one.audience === 'plant');
  const contractor = courses.find((one) => one.audience === 'contractor');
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
      <div className="row spread second">
        <h2>Otros cursos</h2>
        <Link className="pill main" to="/ajustes/cursos/nuevo">
          Agregar
        </Link>
      </div>
      <p className="muted">
        Los hace solo quien los necesita: por su puesto, o porque se lo asignaste en su expediente.
      </p>
      <ul className="list">
        {extra.map((course) => (
          <li key={course.id}>
            <Link className="line" to={`/ajustes/cursos/${course.id}`}>
              <span className="grow">
                <b>{course.name}</b>
                {course.published ? (
                  <small>
                    {course.required ? 'Obligatorio para entrar. ' : 'No detiene el ingreso. '}
                    {describe(course.published)}
                  </small>
                ) : (
                  <small className="bad">Sin publicar: nadie lo ve todavía</small>
                )}
              </span>
              <Next />
            </Link>
          </li>
        ))}
        {extra.length === 0 && <li className="line">Todavía no hay otros cursos.</li>}
      </ul>
    </section>
  );
}

/** Its name, if it stops someone, and which positions need it. What it teaches is in the editor. */
export function CourseDetails() {
  const { id } = useParams();
  const { data, error, reload } = useData(coursesSchema, '/courses');
  const { data: catalog, error: catalogError } = useData(catalogSchema, '/catalog');
  const course = data?.extra.find((one) => one.id === id);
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
  const [removing, setRemoving] = useState(false);
  const [message, setMessage] = useState('');

  async function save(data: FormData) {
    const input = {
      name: field(data, 'name'),
      required: data.has('required'),
      positionIds: data.getAll('position'),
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
      title={course ? 'Editar el curso' : 'Agregar un curso'}
      hint={
        course
          ? 'Quien ya lo pasó conserva su fecha.'
          : 'Primero decí quién lo hace. Después escribís las lecciones y el examen, o usás una capacitación lista.'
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
          <label className="line">
            <span className="grow">
              Obligatorio para entrar
              <small>
                Si está marcado, quien no lo tenga al día no pasa en la portería. Si no, solo le
                sale pendiente.
              </small>
            </span>
            <input name="required" type="checkbox" defaultChecked={course?.required} />
          </label>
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
        </Form>
        {course && !removing && (
          <button
            className="link"
            onClick={() => {
              setRemoving(true);
            }}
          >
            Quitar este curso
          </button>
        )}
        {course && removing && (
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
        )}
        <p className="error" role="alert">
          {message}
        </p>
      </div>
    </FormPage>
  );
}
