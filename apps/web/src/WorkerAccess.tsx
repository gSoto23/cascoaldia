import {
  type ExamResult,
  examResultSchema,
  type WorkerAccess as Access,
  workerAccessSchema,
} from '@radarepp/schema';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { explainError, send, useData } from './api.js';
import { written } from './dates.js';
import { expiration } from './expiration.js';
import { Icon, Screen, Sign } from './signs.js';

const path = '/worker-access';

/** Where to go back when the manager lent their own phone. */
export const RETURN_TO = 'return-to';

/** All a worker sees: their induction, one thing at a time. Opens with a link, without an account. */
export function WorkerAccess() {
  const { data, error, reload } = useData(workerAccessSchema, path);
  if (error) {
    return (
      <Screen scene="warning">
        <h1>No se pudo abrir</h1>
        <p>{error}</p>
        <button className="pill" onClick={() => void reload()}>
          Intentar de nuevo
        </button>
      </Screen>
    );
  }
  return data ? <Ready access={data} /> : null;
}

function Ready({ access }: { access: Access }) {
  const { today, expiresOn, course, plant } = access;
  const [started, setStarted] = useState(false);
  const firstName = access.name.split(' ')[0];

  if (expiration(expiresOn, today) === 'good' && expiresOn) {
    return <Passed expiresOn={expiresOn} title={`${firstName ?? ''}, ya la hiciste`} />;
  }
  if (!course) {
    return (
      <Screen scene="warning">
        <h1>Todavía no hay inducción</h1>
        <p>{plant} no la ha publicado. Avisale a la persona encargada.</p>
      </Screen>
    );
  }
  if (started) return <Course course={course} />;
  return (
    <Screen scene="helmet">
      <h1>Hola, {firstName}</h1>
      <p className="big">
        Esta es la inducción de {plant}: {count(course.lessons.length, 'lección', 'lecciones')} y un
        examen de {count(course.questions.length, 'pregunta', 'preguntas')}.
      </p>
      <button
        className="pill main"
        onClick={() => {
          setStarted(true);
        }}
      >
        Empezar
      </button>
      <p className="muted aside">
        <b>{access.name}</b>, {access.position}. ¿Hay un error? Avisale a la persona encargada.
      </p>
    </Screen>
  );
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Step = { show: 'lesson' | 'question'; index: number } | { show: 'result'; result: ExamResult };

function Course({ course }: { course: NonNullable<Access['course']> }) {
  const { lessons, questions, minCorrect, versionId } = course;
  const [step, setStep] = useState<Step>({ show: 'lesson', index: 0 });
  const [answers, setAnswers] = useState<(number | undefined)[]>([]);
  // The same id every time it is sent, so a lost answer never saves it twice.
  const [examId, setExamId] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Each step reads as a new page, also for who listens to it.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [step]);

  async function deliver() {
    setBusy(true);
    setMessage('');
    try {
      const response = await send(`${path}/exams`, { id: examId, versionId, answers });
      setStep({ show: 'result', result: examResultSchema.parse(await response.json()) });
    } catch (problem) {
      setMessage(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  function again(show: 'lesson' | 'question') {
    setAnswers([]);
    setExamId(crypto.randomUUID());
    setStep({ show, index: 0 });
  }

  if (step.show === 'result') {
    const { expiresOn, correct, total, missed } = step.result;
    if (expiresOn) {
      return (
        <Passed expiresOn={expiresOn} title="¡Pasaste!">
          <p className="big">
            Acertaste {correct} de {total}.
          </p>
        </Passed>
      );
    }
    return (
      <Screen scene="warning">
        <h1 ref={heading} tabIndex={-1}>
          Todavía no
        </h1>
        <p className="big">
          Acertaste {correct} de {total}, y necesitás {minCorrect}. Repasá esto:
        </p>
        <ul className="missed">
          {missed.map((index) => (
            <li key={index}>{questions[index]?.text}</li>
          ))}
        </ul>
        <button
          className="pill main"
          onClick={() => {
            again('lesson');
          }}
        >
          Repasar las lecciones
        </button>
        <button
          className="pill gray"
          onClick={() => {
            again('question');
          }}
        >
          Volver al examen
        </button>
      </Screen>
    );
  }

  const { show, index } = step;
  const all = show === 'lesson' ? lessons : questions;
  const back = (index > 0 || show === 'question') && (
    <button
      className="round"
      aria-label="Volver"
      onClick={() => {
        setMessage('');
        setStep(
          index > 0 ? { show, index: index - 1 } : { show: 'lesson', index: lessons.length - 1 },
        );
      }}
    >
      <Icon name="back" />
    </button>
  );
  const bar = (
    <div
      className="steps"
      role="img"
      aria-label={`${show === 'lesson' ? 'Lección' : 'Pregunta'} ${index + 1} de ${all.length}`}
    >
      {all.map((_, i) => (
        <i key={i} className={i <= index ? 'on' : ''} />
      ))}
    </div>
  );

  const lesson = show === 'lesson' ? lessons[index] : undefined;
  if (lesson) {
    const last = index === lessons.length - 1;
    return (
      <Screen scene={lesson.picture} top={back || undefined}>
        {bar}
        <h1 ref={heading} tabIndex={-1}>
          {lesson.title}
        </h1>
        <p className="big">{lesson.text}</p>
        {lesson.doTip && (
          <p className="row tip">
            <Sign tone="go" show="check" size={38} label="Sí" />
            {lesson.doTip}
          </p>
        )}
        {lesson.dontTip && (
          <p className="row tip">
            <Sign tone="stop" show="cross" size={40} label="No" />
            {lesson.dontTip}
          </p>
        )}
        <button
          className="pill main"
          onClick={() => {
            setStep(last ? { show: 'question', index: 0 } : { show, index: index + 1 });
          }}
        >
          {last ? 'Ir al examen' : 'Siguiente'}
        </button>
      </Screen>
    );
  }

  const question = questions[index];
  if (!question) return null;
  const last = index === questions.length - 1;
  return (
    <main className="exam">
      {back}
      {bar}
      <h1 ref={heading} tabIndex={-1} id="question">
        {question.text}
      </h1>
      <div role="radiogroup" aria-labelledby="question" className="stack">
        {question.options.map((option, i) => (
          <label key={option}>
            <input
              type="radio"
              name="option"
              checked={answers[index] === i}
              onChange={() => {
                const next = questions.map((_, q) => (q === index ? i : answers[q]));
                setAnswers(next);
                // Other answers make another exam.
                setExamId(crypto.randomUUID());
              }}
            />
            {option}
          </label>
        ))}
      </div>
      <p className="error" role="alert">
        {message}
      </p>
      <button
        className="pill main"
        disabled={answers[index] === undefined || busy}
        onClick={() => {
          if (last) void deliver();
          else setStep({ show, index: index + 1 });
        }}
      >
        {last ? 'Entregar el examen' : 'Siguiente'}
      </button>
    </main>
  );
}

interface PassedProps {
  title: string;
  expiresOn: string;
  children?: ReactNode;
}

function Passed({ title, expiresOn, children }: PassedProps) {
  const returnTo = sessionStorage.getItem(RETURN_TO);
  return (
    <Screen scene="check">
      <h1>{title}</h1>
      {children}
      <p className="big">
        Tu inducción vale hasta el <b>{written(expiresOn)}</b>. Ya quedó guardada: no tenés que
        mandar nada.
      </p>
      {returnTo && (
        <a
          className="pill"
          href={returnTo}
          onClick={() => {
            sessionStorage.removeItem(RETURN_TO);
          }}
        >
          Volver al expediente
        </a>
      )}
    </Screen>
  );
}
