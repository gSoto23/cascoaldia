import {
  type Attempt,
  attemptDetailSchema,
  type ExtraCourse,
  type PersonDetail,
  expiration,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { CourseSign, CourseText } from './courses.js';
import { written } from './dates.js';
import { ExpirationSign, ExpirationText } from './expiration.js';
import { field, Form } from './Form.js';
import { lend } from './profile-token.js';
import { createLink } from './ShareLink.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign } from './signs.js';
import { base } from './base.js';

interface Props {
  detail: PersonDetail;
  /** The ones of the plant, to give another. */
  courses: ExtraCourse[];
  onChange: () => Promise<void>;
}

/** The induction, the courses this person has to take, and every exam. */
export function PersonCourses({ detail, courses, onChange }: Props) {
  const { person, today, exams } = detail;
  const { inductionExpiresOn: expiresOn } = person;
  const [message, setMessage] = useState('');
  const others = courses.filter(
    ({ id, published }) => published && !person.courses.some((one) => one.id === id),
  );
  const pending = [expiresOn, ...person.courses.map((course) => course.expiresOn)].some(
    (day) => expiration(day, today) !== 'good',
  );

  async function change(courseId: string, method: 'PUT' | 'DELETE') {
    setMessage('');
    try {
      await send(`/people/${person.id}/courses/${courseId}`, undefined, method);
      await onChange();
    } catch (problem) {
      setMessage(explainError(problem));
    }
  }

  return (
    <section className="part stack" aria-label="Inducción y cursos">
      <h2>Inducción y cursos</h2>
      <div className="row">
        <ExpirationSign expiresOn={expiresOn} today={today} size={40} missing="Sin hacer" />
        <span className="grow">
          <b>Inducción</b>
          <ExpirationText expiresOn={expiresOn} today={today} missing="Sin hacer" />
        </span>
      </div>
      {person.courses.map((course) => (
        <div className="row" key={course.id}>
          <CourseSign course={course} today={today} size={40} />
          <span className="grow">
            <b>{course.name}</b>
            <CourseText course={course} today={today} />
            {!course.required && <small>No detiene el ingreso</small>}
          </span>
          {course.own && (
            <button
              className="link"
              aria-label={`Quitar: ${course.name}`}
              onClick={() => void change(course.id, 'DELETE')}
            >
              Quitar
            </button>
          )}
        </div>
      ))}
      {others.length > 0 && (
        <label>
          Asignarle otro curso
          <select
            value=""
            onChange={(event) => {
              void change(event.target.value, 'PUT');
            }}
          >
            <option value="">Elegí uno</option>
            {others.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {pending && (
        <LearnHere personId={person.id} className="link">
          Hacer lo pendiente en este celular
        </LearnHere>
      )}
      <p className="error" role="alert">
        {message}
      </p>
      {exams.map((attempt) => (
        <article className="delivery row" key={attempt.id}>
          <span className={`grow ${attempt.correction ? 'struck' : ''}`}>
            <b>{result(attempt)}</b>
            <small>
              {attempt.course?.name ?? 'Inducción'}, {written(attempt.takenOn)}
            </small>
            {attempt.correction && <small className="bad">No cuenta</small>}
          </span>
          <Link className="link" to={`/inducciones/${attempt.id}`}>
            Ver el examen
          </Link>
        </article>
      ))}
    </section>
  );
}

interface LearnProps {
  personId: string;
  className: string;
  children: string;
}

/** Lends this phone to the person, to do what is pending. */
export function LearnHere({ personId, className, children }: LearnProps) {
  const [message, setMessage] = useState('');
  return (
    <>
      <button
        className={className}
        onClick={() => {
          createLink(`/people/${personId}/induction-link`, '/perfil').then(
            (address) => {
              lend(`${base}/personal/${personId}`);
              location.href = address;
            },
            (problem: unknown) => {
              setMessage(explainError(problem));
            },
          );
        }}
      >
        {children}
      </button>
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
    </>
  );
}

const result = ({ expiresOn, correct, total }: Attempt) =>
  `${expiresOn ? 'Pasó' : 'No pasó'}: ${correct} de ${total}`;

/** The exact questions of that day, and what the person chose. */
export function AttemptPage() {
  const { id = '' } = useParams();
  const {
    data: attempt,
    error,
    reload,
  } = useData(attemptDetailSchema, `/induction-attempts/${id}`);
  if (!attempt) {
    return (
      <Shell>
        <Back to="/personal" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const { person, correction, questions } = attempt;
  return (
    <Shell>
      <Back to={`/personal/${person.id}`} />
      <h1>{result(attempt)}</h1>
      <p className="muted">
        {person.name}, {attempt.course?.name ?? 'inducción'}, {written(attempt.takenOn)}. Contestó
        la versión {attempt.version}.
      </p>
      <ol className="answers">
        {questions.map(({ text, options, answer, chosen }, i) => (
          <li key={i}>
            <h2>{text}</h2>
            <p className="row">
              <Sign
                tone={chosen === answer ? 'go' : 'stop'}
                show={chosen === answer ? 'check' : 'cross'}
                size={32}
                label={chosen === answer ? 'Bien' : 'Mal'}
              />
              {options[chosen]}
            </p>
            {chosen !== answer && <small>La correcta: {options[answer]}</small>}
          </li>
        ))}
      </ol>
      {correction ? (
        <p className="bad">
          No cuenta: {correction.reason} ({correction.correctedBy})
        </p>
      ) : (
        <Form
          action="Anular el examen"
          onSubmit={async (data) => {
            try {
              await send(`/induction-attempts/${id}/correction`, { reason: field(data, 'reason') });
              await reload();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            ¿Hubo un error, o lo hizo otra persona? Se conserva, pero deja de contar.
            <input name="reason" minLength={3} maxLength={300} required />
          </label>
        </Form>
      )}
    </Shell>
  );
}
