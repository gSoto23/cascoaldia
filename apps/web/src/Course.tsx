import type { CourseContent, CourseMaterial, ExamInput, ExamResult } from '@radarepp/schema';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { explainError } from './api.js';
import { written } from './dates.js';
import { mediaAddress } from './media.js';
import { narrationOf, questionNarrationOf } from './narration.js';
import { Icon, Screen, Sign } from './signs.js';
import { useVoice } from './voice.js';

type Step = { show: 'lesson' | 'question'; index: number } | { show: 'result'; result: ExamResult };

interface Props {
  course: Pick<CourseContent, 'lessons' | 'minCorrect'> & Pick<CourseMaterial, 'questions'>;
  /** What they passed: `Tu inducción` or the name of the course. */
  name: string;
  onClose: () => void;
  /** Without it, it is only to look at: no answer is needed and nothing is saved. */
  onDeliver?: (exam: Pick<ExamInput, 'id' | 'answers'>) => Promise<ExamResult>;
}

/** The lessons and the exam, one thing at a time. */
export function Course({ course, name, onClose, onDeliver }: Props) {
  const { lessons, questions, minCorrect } = course;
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

  const lesson = step.show === 'lesson' ? lessons[step.index] : undefined;
  const question = step.show === 'question' ? questions[step.index] : undefined;
  const recorded = lesson?.media?.kind === 'audio' ? mediaAddress(lesson.media) : undefined;
  const { silent, control } = useVoice(
    recorded ?? (lesson ? narrationOf(lesson) : question && questionNarrationOf(question)),
  );

  async function deliver() {
    if (!onDeliver) {
      onClose();
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await onDeliver({ id: examId, answers: answers.map((one) => one ?? -1) });
      setStep({ show: 'result', result });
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
        <Passed expiresOn={expiresOn} title="¡Pasaste!" name={name} onClose={onClose}>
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
  const first = index === 0 && show === 'lesson';
  const back = (
    <button
      className="round"
      aria-label="Volver"
      onClick={() => {
        setMessage('');
        if (first) {
          onClose();
          return;
        }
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

  if (lesson) {
    const last = index === lessons.length - 1;
    const { media } = lesson;
    return (
      <Screen
        scene={lesson.picture}
        video={
          media?.kind === 'video' && (
            <video
              key={media.id}
              src={mediaAddress(media)}
              controls
              autoPlay={!silent}
              playsInline
              preload="metadata"
            />
          )
        }
        top={
          <>
            {back}
            {control}
          </>
        }
      >
        {bar}
        <h1 ref={heading} tabIndex={-1}>
          {lesson.title}
        </h1>
        {lesson.text && <p className="big">{lesson.text}</p>}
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

  if (!question) return null;
  const last = index === questions.length - 1;
  return (
    <main className="exam">
      <div className="exam-top">
        {back}
        {control}
      </div>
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
        disabled={(onDeliver && answers[index] === undefined) || busy}
        onClick={() => {
          if (last) void deliver();
          else setStep({ show, index: index + 1 });
        }}
      >
        {last ? (onDeliver ? 'Entregar el examen' : 'Terminar') : 'Siguiente'}
      </button>
    </main>
  );
}

interface PassedProps {
  name: string;
  title: string;
  expiresOn: string;
  onClose: () => void;
  children?: ReactNode;
}

function Passed({ title, name, expiresOn, onClose, children }: PassedProps) {
  return (
    <Screen scene="check">
      <h1>{title}</h1>
      {children}
      <p className="big">
        {name} vale hasta el <b>{written(expiresOn)}</b>. Ya quedó guardada: no tenés que mandar
        nada.
      </p>
      <button className="pill main" onClick={onClose}>
        Volver a mi perfil
      </button>
    </Screen>
  );
}
