import {
  type Audience,
  type Course,
  type CourseContent,
  courseContentSchema,
  type CourseKey,
  coursesSchema,
  type Lesson,
  type Question,
} from '@radarepp/schema';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Icon } from './signs.js';
import { narrationOf, questionNarrationOf } from './narration.js';
import { PictureInput, SituationInput } from './pictures.js';
import { readyCourses } from './ready-courses.js';

const lesson: Lesson = { title: '', picture: 'helmet', text: '', doTip: '', dontTip: '' };
const question: Question = { text: '', options: ['', ''], answer: 0 };
const blank: CourseContent = {
  lessons: [lesson],
  questions: [question],
  minCorrect: 1,
  validDays: 365,
};

/** The lessons and the exam of an induction. */
export function CourseForm() {
  const { audience: name = '' } = useParams();
  const { data, error, reload } = useData(coursesSchema, '/courses');
  if (!data) return <Loading error={error} onRetry={reload} />;
  const contractor = name === 'contratistas';
  const find = (wanted: Audience) => data.courses.find((course) => course.audience === wanted);
  const own = find(contractor ? 'contractor' : 'plant');
  return (
    <Editor
      course={contractor ? 'contractor' : 'plant'}
      own={own}
      start={(own ?? find('plant'))?.content}
      title={contractor ? 'Inducción de contratistas' : 'Inducción de la planta'}
      hint={
        contractor && !own
          ? 'Hoy los contratistas hacen la de la planta. Al publicar esta, tendrán la suya.'
          : 'Al publicar, quien ya la pasó conserva su fecha. Los demás hacen la nueva.'
      }
    />
  );
}

/** The same for one of the other courses. */
export function ExtraCourseForm() {
  const { id = '' } = useParams();
  const { data, error, reload } = useData(coursesSchema, '/courses');
  const course = data?.extra.find((one) => one.id === id);
  if (!course) {
    return <Loading error={error ?? (data && 'Ese curso ya no existe.')} onRetry={reload} />;
  }
  const { name, published } = course;
  return (
    <Editor
      course={id}
      own={published ?? undefined}
      offerReady={!published}
      start={published?.content}
      title={name}
      hint={
        published
          ? 'Al publicar, quien ya lo pasó conserva su fecha. Los demás hacen el nuevo.'
          : 'Al publicarlo, les sale en su perfil a quienes les toca.'
      }
    />
  );
}

function Loading(props: { error: string | undefined; onRetry: () => Promise<void> }) {
  return (
    <Shell>
      <Back to="/ajustes/induccion" />
      <Waiting {...props} />
    </Shell>
  );
}

interface EditorProps {
  course: CourseKey;
  /** What is published now. */
  own: Pick<Course, 'number'> | undefined;
  /** What to start writing from. */
  start: CourseContent | undefined;
  title: string;
  hint: string;
  /** Shows the courses that are already written. */
  offerReady?: boolean;
}

/** The lesson or the question that is open. The others show only their title. */
interface Place {
  list: 'lessons' | 'questions';
  index: number;
}

function Editor({ course, own, start, title, hint, offerReady }: EditorProps) {
  const navigate = useNavigate();
  const [content, setContent] = useState(() => start ?? blank);
  const [open, setOpen] = useState<Place | undefined>(
    start ? undefined : { list: 'lessons', index: 0 },
  );
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { lessons, questions, minCorrect, validDays } = content;
  const change = (part: Partial<CourseContent>) => {
    setMessage('');
    setContent({ ...content, ...part });
  };

  async function publish() {
    const checked = courseContentSchema.safeParse(content);
    if (!checked.success) {
      const [list, index] = checked.error.issues[0]?.path ?? [];
      if ((list === 'lessons' || list === 'questions') && typeof index === 'number') {
        setOpen({ list, index });
        setMessage(
          list === 'lessons'
            ? `A la lección ${index + 1} le falta el título o la explicación.`
            : `A la pregunta ${index + 1} le falta texto, o tiene dos opciones iguales.`,
        );
      } else {
        setMessage('Revisá cuántas hay que acertar y cuántos días vale.');
      }
      return;
    }
    setBusy(true);
    try {
      await send(
        `/courses/${course}`,
        { replaces: own?.number ?? 0, content: checked.data },
        'PUT',
      );
      await navigate('/ajustes/induccion');
    } catch (problem) {
      setMessage(explainError(problem));
    } finally {
      setBusy(false);
    }
  }

  const list = <T,>(name: Place['list'], items: T[], set: (items: T[]) => void) => ({
    isOpen: (index: number) => open?.list === name && open.index === index,
    toggle: (index: number) => {
      const same = open?.list === name && open.index === index;
      setOpen(same ? undefined : { list: name, index });
    },
    set: (index: number, item: T) => {
      set(items.map((one, i) => (i === index ? item : one)));
    },
    add: (item: T) => {
      set([...items, item]);
      setOpen({ list: name, index: items.length });
    },
    remove: (index: number) => {
      set(items.filter((_, i) => i !== index));
      setOpen(undefined);
    },
    /** One place up. */
    raise: (index: number) => {
      const next = [...items];
      next.splice(index - 1, 0, ...next.splice(index, 1));
      set(next);
      setOpen(undefined);
    },
  });
  const lessonList = list('lessons', lessons, (next) => {
    change({ lessons: next });
  });
  const questionList = list('questions', questions, (next) => {
    // With fewer questions, asking for more right answers than there are makes no sense.
    change({ questions: next, minCorrect: Math.min(minCorrect, Math.max(next.length, 1)) });
  });

  return (
    <Shell>
      <Back to="/ajustes/induccion" />
      <h1>{title}</h1>
      <p className="muted">{hint}</p>

      {offerReady && content === blank && (
        <section className="stack">
          <h2>Capacitaciones listas</h2>
          <p className="muted">
            Traen lecciones, dibujos, voz y examen. Antes de publicar, revisala con salud
            ocupacional y ponele lo propio de tu planta.
          </p>
          <ul className="list">
            {readyCourses.map((ready) => (
              <li key={ready.name}>
                <button
                  className="line"
                  onClick={() => {
                    setContent(ready.content);
                    setOpen(undefined);
                  }}
                >
                  <span className="grow">
                    <b>{ready.name}</b>
                    <small>
                      Lecciones: {ready.content.lessons.length}. Preguntas:{' '}
                      {ready.content.questions.length}.
                    </small>
                  </span>
                  <b>Usar</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h2>Lecciones</h2>
      <ol className="editor">
        {lessons.map((item, index) => (
          <Item
            key={index}
            index={index}
            title={item.title || 'Lección sin título'}
            open={lessonList.isOpen(index)}
            onToggle={() => {
              lessonList.toggle(index);
            }}
            onRaise={() => {
              lessonList.raise(index);
            }}
            onRemove={
              lessons.length > 1
                ? () => {
                    lessonList.remove(index);
                  }
                : undefined
            }
          >
            <LessonFields
              lesson={item}
              name={`lesson-${index}`}
              onChange={(next) => {
                lessonList.set(index, next);
              }}
            />
          </Item>
        ))}
      </ol>
      {lessons.length < 20 && (
        <button
          className="pill gray"
          onClick={() => {
            lessonList.add(lesson);
          }}
        >
          Agregar una lección
        </button>
      )}

      <h2>Examen</h2>
      <ol className="editor">
        {questions.map((item, index) => (
          <Item
            key={index}
            index={index}
            title={item.text || 'Pregunta sin texto'}
            open={questionList.isOpen(index)}
            onToggle={() => {
              questionList.toggle(index);
            }}
            onRaise={() => {
              questionList.raise(index);
            }}
            onRemove={
              questions.length > 1
                ? () => {
                    questionList.remove(index);
                  }
                : undefined
            }
          >
            <QuestionFields
              question={item}
              name={`question-${index}`}
              onChange={(next) => {
                questionList.set(index, next);
              }}
            />
          </Item>
        ))}
      </ol>
      {questions.length < 20 && (
        <button
          className="pill gray"
          onClick={() => {
            questionList.add(question);
          }}
        >
          Agregar una pregunta
        </button>
      )}

      <h2>Para pasar</h2>
      <label>
        ¿Cuántas de las {questions.length} hay que acertar?
        <select
          value={minCorrect}
          onChange={(event) => {
            change({ minCorrect: Number(event.target.value) });
          }}
        >
          {questions.map((_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <label>
        ¿Cuántos días vale?
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={3650}
          value={validDays || ''}
          onChange={(event) => {
            change({ validDays: Number(event.target.value) });
          }}
        />
      </label>
      <p className="error" role="alert">
        {message}
      </p>
      <button className="pill main" disabled={busy} onClick={() => void publish()}>
        Publicar
      </button>
    </Shell>
  );
}

interface ItemProps {
  index: number;
  title: string;
  open: boolean;
  onToggle: () => void;
  onRaise: () => void;
  /** Missing on the only one left. */
  onRemove: (() => void) | undefined;
  children: ReactNode;
}

function Item({ index, title, open, onToggle, onRaise, onRemove, children }: ItemProps) {
  return (
    <li>
      <button className="line" aria-expanded={open} onClick={onToggle}>
        <span className="number">{index + 1}</span>
        <b className="grow">{title}</b>
        <span className="turn">
          <Icon name="back" size={20} />
        </span>
      </button>
      {open && (
        <div className="stack">
          {children}
          <div className="links">
            {index > 0 && (
              <button className="link" onClick={onRaise}>
                Subir un lugar
              </button>
            )}
            {onRemove && (
              <button className="link" onClick={onRemove}>
                Quitar
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

interface FieldsProps<T> {
  /** Tells the choices of one item from those of the next. */
  name: string;
  onChange: (next: T) => void;
}

function LessonFields({ lesson, name, onChange }: FieldsProps<Lesson> & { lesson: Lesson }) {
  const text = (key: 'title' | 'doTip' | 'dontTip', max: number) => ({
    value: lesson[key],
    maxLength: max,
    onChange: (event: { target: { value: string } }) => {
      onChange({ ...lesson, [key]: event.target.value });
    },
  });
  return (
    <>
      {narrationOf(lesson) && (
        <p className="muted">
          Esta lección se puede escuchar. Si cambiás lo que dice, queda solo con texto.
        </p>
      )}
      <label>
        Título
        <input {...text('title', 80)} />
      </label>
      <label>
        Explicación, en pocas palabras
        <textarea
          rows={4}
          maxLength={1000}
          value={lesson.text}
          onChange={(event) => {
            onChange({ ...lesson, text: event.target.value });
          }}
        />
      </label>
      <PictureInput
        title="Dibujo"
        name={name}
        value={lesson.picture}
        onChange={(picture) => {
          onChange({ ...lesson, picture });
        }}
      />
      <SituationInput
        name={name}
        value={lesson.picture}
        onChange={(picture) => {
          onChange({ ...lesson, picture });
        }}
      />
      <label>
        Qué hacer (opcional)
        <input {...text('doTip', 160)} />
      </label>
      <label>
        Qué no hacer (opcional)
        <input {...text('dontTip', 160)} />
      </label>
    </>
  );
}

function QuestionFields({
  question,
  name,
  onChange,
}: FieldsProps<Question> & { question: Question }) {
  const { text, options, answer } = question;
  return (
    <>
      {questionNarrationOf(question) && (
        <p className="muted">
          Esta pregunta se puede escuchar. Si cambiás lo que dice, queda solo con texto.
        </p>
      )}
      <label>
        Pregunta
        <input
          value={text}
          maxLength={300}
          onChange={(event) => {
            onChange({ ...question, text: event.target.value });
          }}
        />
      </label>
      <fieldset className="stack">
        <legend>Opciones. Marcá la correcta.</legend>
        {options.map((option, index) => (
          <div className="row option" key={index}>
            <input
              type="radio"
              name={name}
              aria-label={`La opción ${index + 1} es la correcta`}
              checked={index === answer}
              onChange={() => {
                onChange({ ...question, answer: index });
              }}
            />
            <input
              aria-label={`Opción ${index + 1}`}
              value={option}
              maxLength={160}
              onChange={(event) => {
                const next = options.map((one, i) => (i === index ? event.target.value : one));
                onChange({ ...question, options: next });
              }}
            />
          </div>
        ))}
      </fieldset>
      <div className="links">
        {options.length < 4 && (
          <button
            className="link"
            onClick={() => {
              onChange({ ...question, options: [...options, ''] });
            }}
          >
            Agregar una opción
          </button>
        )}
        {options.length > 2 && (
          <button
            className="link"
            onClick={() => {
              const next = options.slice(0, -1);
              onChange({ ...question, options: next, answer: Math.min(answer, next.length - 1) });
            }}
          >
            Quitar la última opción
          </button>
        )}
      </div>
    </>
  );
}
