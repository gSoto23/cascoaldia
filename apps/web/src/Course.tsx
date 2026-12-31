import type { CourseContent, CourseMaterial, ExamInput, ExamResult } from '@radarepp/schema';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Activity, useFinding } from './Activity.js';
import { explainError } from './api.js';
import { written } from './dates.js';
import { mediaAddress } from './media.js';
import { narrationOf, questionNarrationOf, recordingOf } from './narration.js';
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
  // By lesson. Whoever goes back does not have to repeat it.
  const [done, setDone] = useState<number[]>([]);
  /** What the last thing they did explains, instead of the beginning of the lesson. */
  const [said, setSaid] = useState<{ step: Step; text: string }>();
  const at = step.show === 'lesson' ? step.index : -1;
  const finished = done.includes(at);
  const doing = {
    onSay: (text: string) => {
      setSaid({ step, text });
    },
    onDone: () => {
      setDone((before) => [...before, at]);
    },
  };
  const recorded = lesson?.media?.kind === 'audio' ? mediaAddress(lesson.media) : undefined;
  const explained = said?.step === step ? said.text : undefined;
  const { silent, control } = useVoice(
    explained
      ? recordingOf(explained)
      : (recorded ?? (lesson ? narrationOf(lesson) : question && questionNarrationOf(question))),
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
  // Who only looks may leave from anywhere: there is nothing to lose.
  const controls = (
    <>
      {control}
      {!onDeliver && (
        <button className="round close" aria-label="Cerrar" onClick={onClose}>
          <Icon name="close" />
        </button>
      )}
    </>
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
    return (
      <LessonScreen
        // Another lesson starts its activity again.
        key={index}
        lesson={lesson}
        back={back}
        bar={bar}
        heading={heading}
        silent={silent}
        control={controls}
        finished={finished}
        // The manager only looks.
        waits={Boolean(onDeliver && lesson.activity && !finished)}
        last={index === lessons.length - 1}
        onNext={() => {
          const last = index === lessons.length - 1;
          setStep(last ? { show: 'question', index: 0 } : { show, index: index + 1 });
        }}
        {...doing}
      />
    );
  }

  if (!question) return null;
  const last = index === questions.length - 1;
  return (
    <main className="exam">
      <div className="exam-top">
        {back}
        {controls}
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

interface LessonProps {
  lesson: Props['course']['lessons'][number];
  back: ReactNode;
  bar: ReactNode;
  heading: RefObject<HTMLHeadingElement | null>;
  silent: boolean;
  control: ReactNode;
  finished: boolean;
  waits: boolean;
  last: boolean;
  onNext: () => void;
  onSay: (text: string) => void;
  onDone: () => void;
}

function LessonScreen(props: LessonProps) {
  const { lesson, back, bar, heading, silent, control, finished, waits, last, onNext } = props;
  const { media, activity } = lesson;
  const finding = useFinding({ activity, onSay: props.onSay, onDone: props.onDone });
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
      over={finding.over}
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
      {finding.under}
      {activity && <Activity activity={activity} onSay={props.onSay} onDone={props.onDone} />}
      {(!activity || finished) && (
        <>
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
        </>
      )}
      <button className="pill main" disabled={waits} onClick={onNext}>
        {last ? 'Ir al examen' : 'Siguiente'}
      </button>
    </Screen>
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
