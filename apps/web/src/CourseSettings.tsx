import {
  type Assignment,
  type Catalog,
  catalogSchema,
  type Course,
  type Courses,
  coursesSchema,
  type ExtraCourse,
  type LibraryCourse,
  librarySchema,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { Confirm } from './Confirm.js';
import { Course as Preview } from './Course.js';
import { Form } from './Form.js';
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

interface AssignmentProps {
  value: Assignment;
  catalog: Catalog;
  onChange: (next: Assignment) => void;
}

/** Who takes it, and if it stops them at the gate. */
export function AssignmentFields({ value, catalog, onChange }: AssignmentProps) {
  const { everyone, positionIds, required } = value;
  const who = (title: string, note: string, marked: boolean) => (
    <li>
      <label>
        <b>
          {title}
          {note && <small>{note}</small>}
        </b>
        <input
          type="radio"
          name="who"
          checked={everyone === marked}
          onChange={() => {
            onChange({ ...value, everyone: marked });
          }}
        />
      </label>
    </li>
  );
  return (
    <>
      <fieldset className="choices">
        <legend>¿Quién lo hace?</legend>
        <ul>
          {who('Toda la planta', 'También los contratistas', true)}
          {who('Solo algunos puestos', '', false)}
        </ul>
      </fieldset>
      {!everyone && (
        <fieldset className="choices">
          <legend>¿Qué puestos lo necesitan?</legend>
          <ul>
            {catalog.positions.map(({ id, name }) => (
              <li key={id}>
                <label>
                  <b>{name}</b>
                  <input
                    type="checkbox"
                    checked={positionIds.includes(id)}
                    onChange={(event) => {
                      const others = positionIds.filter((one) => one !== id);
                      onChange({
                        ...value,
                        positionIds: event.target.checked ? [...others, id] : others,
                      });
                    }}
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
        <input
          type="checkbox"
          checked={required}
          onChange={(event) => {
            onChange({ ...value, required: event.target.checked });
          }}
        />
      </label>
    </>
  );
}

export function Remove({ course }: { course: ExtraCourse }) {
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
  const [choice, setChoice] = useState<Assignment>(
    course ?? { required: false, everyone: true, positionIds: [] },
  );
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
          onSubmit={async () => {
            try {
              await send(`/library/${key}`, choice, 'PUT');
              await navigate('/ajustes/induccion');
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <AssignmentFields value={choice} catalog={catalog} onChange={setChoice} />
        </Form>
        {course && <Remove course={course} />}
      </div>
    </FormPage>
  );
}
