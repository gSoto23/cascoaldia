import {
  type Assignment,
  type Audience,
  type Catalog,
  catalogSchema,
  type CourseContent,
  courseContentSchema,
  type CourseKey,
  coursesSchema,
  createdSchema,
  type ExtraCourse,
  type Lesson,
  type Media,
  mediaSchema,
  type Question,
} from '@radarepp/schema';
import { type ReactNode, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { explainError, send, upload, useData } from './api.js';
import { Course as Preview } from './Course.js';
import { AssignmentFields, Remove } from './CourseSettings.js';
import { type Draft, draftOf, forgetDraft, keepDraft, type Written } from './course-draft.js';
import { field, Form } from './Form.js';
import { mediaAddress, problemOf } from './media.js';
import { pictureNames, PictureInput, SituationInput, situationNames } from './pictures.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';
import { Icon } from './signs.js';
import { spoken } from './spoken.js';

const newLesson = (): Written => ({
  key: crypto.randomUUID(),
  title: '',
  picture: 'other',
  text: '',
  doTip: '',
  dontTip: '',
});
const question: Question = { text: '', options: ['', ''], answer: 0 };
/** What is asked to pass until someone chooses another number. */
const usual = (questions: number) => Math.max(1, Math.ceil(questions * 0.8));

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
      version={own?.number ?? 0}
      start={(own ?? find('plant'))?.content}
      speech={data.speech}
      title={contractor ? 'Inducción de contratistas' : 'Inducción de la planta'}
      hint={
        contractor && !own
          ? 'Hoy los contratistas hacen la de la planta. Al publicar esta, tendrán la suya.'
          : 'Al publicar, quien ya la pasó conserva su fecha. Los demás hacen la nueva.'
      }
    />
  );
}

/** A course of the plant starts with its name. The rest is one step after the other. */
export function NewCourse() {
  const navigate = useNavigate();
  return (
    <FormPage
      back="/ajustes/induccion"
      title="Crear un curso"
      hint="Para lo que es solo de tu planta: conocer el lugar o usar una máquina."
    >
      <Form
        action="Empezar"
        onSubmit={async (data) => {
          try {
            const input = { name: field(data, 'name'), required: false, everyone: true };
            const response = await send('/courses', { ...input, positionIds: [] });
            const { id } = createdSchema.parse(await response.json());
            await navigate(`/ajustes/cursos/${id}`, { replace: true });
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <label>
          ¿Cómo se llama el curso?
          <input name="name" maxLength={80} placeholder="Uso de la prensa" required autoFocus />
        </label>
      </Form>
    </FormPage>
  );
}

/** One the plant writes: what it teaches, its exam and who takes it. */
export function OwnCourseForm() {
  const { id = '' } = useParams();
  const { data, error, reload } = useData(coursesSchema, '/courses');
  const { data: catalog, error: catalogError } = useData(catalogSchema, '/catalog');
  const course = data?.extra.find((one) => one.id === id && !one.library);
  if (!data || !course || !catalog) {
    const gone = data && !course ? 'Ese curso ya no existe.' : undefined;
    return <Loading error={error ?? catalogError ?? gone} onRetry={reload} />;
  }
  const { published } = course;
  return (
    <Editor
      key={id}
      course={id}
      version={published?.number ?? 0}
      start={published?.content}
      speech={data.speech}
      own={{ course, catalog }}
      title={course.name}
      hint={
        published
          ? 'Al publicar, quien ya lo pasó conserva su fecha. Los demás hacen el nuevo.'
          : 'Nadie lo ve hasta que lo publiqués. Lo que escribís se guarda en este aparato.'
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
  /** What is published now, or 0. */
  version: number;
  /** What to start writing from. */
  start: CourseContent | undefined;
  /** If a text can be turned into voice. */
  speech: boolean;
  /** An induction has neither a name nor someone to choose. */
  own?: { course: ExtraCourse; catalog: Catalog };
  title: string;
  hint: string;
}

/** The lesson or the question that is open. The others show only their title. */
interface Place {
  list: 'lessons' | 'questions';
  index: number;
}

const titles = ['Lecciones', 'Examen', 'Quién lo hace'];

function Editor({ course, version, start, speech, own, title, hint }: EditorProps) {
  const navigate = useNavigate();
  const fresh = (): Draft => ({
    name: own?.course.name ?? '',
    lessons: start?.lessons.map((one) => ({ ...one, key: crypto.randomUUID() })) ?? [newLesson()],
    questions: start?.questions ?? [question],
    minCorrect: start?.minCorrect ?? 1,
    validDays: start?.validDays ?? 365,
    assignment: {
      required: own?.course.required ?? false,
      everyone: own?.course.everyone ?? true,
      positionIds: own?.course.positionIds ?? [],
    },
  });
  const [kept, setKept] = useState(() => draftOf(course, version));
  const [draft, setDraft] = useState(() => kept ?? fresh());
  const [changed, setChanged] = useState(false);
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState<Place | undefined>(
    start ? undefined : { list: 'lessons', index: 0 },
  );
  const [looking, setLooking] = useState(false);
  /** What is on its way, by lesson: how much of a file, or a voice. */
  const [coming, setComing] = useState<Record<string, number | 'voice'>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { name, lessons, questions, minCorrect, validDays, assignment } = draft;

  // A phone may close the page at any moment: nobody should write it twice.
  useEffect(() => {
    if (changed) keepDraft(course, version, draft);
  }, [changed, course, version, draft]);

  // A function, because a file arrives while someone keeps writing.
  const change = (next: (before: Draft) => Partial<Draft>) => {
    setMessage('');
    setChanged(true);
    setDraft((before) => ({ ...before, ...next(before) }));
  };
  const changeLesson = (key: string, part: Partial<Lesson>) => {
    change((before) => ({
      lessons: before.lessons.map((one) => (one.key === key ? { ...one, ...part } : one)),
    }));
  };

  /** Anything that takes a while and ends in a video or an audio of one lesson. */
  async function bring(key: string, how: number | 'voice', get: () => Promise<unknown>) {
    setMessage('');
    setComing((before) => ({ ...before, [key]: how }));
    try {
      changeLesson(key, { media: mediaSchema.parse(await get()) });
    } catch (problem) {
      setMessage(explainError(problem));
    } finally {
      setComing((before) =>
        Object.fromEntries(Object.entries(before).filter(([one]) => one !== key)),
      );
    }
  }

  async function addFile(key: string, kind: Media['kind'], file: File) {
    const problem = await problemOf(file, kind);
    if (problem) {
      setMessage(problem);
      return;
    }
    await bring(key, 0, () =>
      upload(`/course-media/${kind}`, file, (percent) => {
        setComing((before) => ({ ...before, [key]: percent }));
      }),
    );
  }

  const show = (place: Place, text: string) => {
    setStep(place.list === 'lessons' ? 0 : 1);
    setOpen(place);
    setMessage(text);
  };

  async function publish() {
    if (Object.keys(coming).length > 0) {
      setMessage('Esperá a que termine de subir el archivo.');
      return;
    }
    const old = lessons.findIndex((one) => one.media?.says && one.media.says !== spoken(one));
    if (old >= 0) {
      show({ list: 'lessons', index: old }, `La voz de la lección ${old + 1} dice el texto viejo.`);
      return;
    }
    const checked = courseContentSchema.safeParse({ lessons, questions, minCorrect, validDays });
    if (!checked.success) {
      const [list, index] = checked.error.issues[0]?.path ?? [];
      if (list === 'lessons' && typeof index === 'number') {
        const text = `A la lección ${index + 1} le falta el título, o qué enseñar: un texto, un video o un audio.`;
        show({ list, index }, text);
      } else if (list === 'questions' && typeof index === 'number') {
        const text = `A la pregunta ${index + 1} le falta texto, o tiene dos opciones iguales.`;
        show({ list, index }, text);
      } else {
        setStep(1);
        setMessage('Revisá cuántas hay que acertar y cuántos días vale.');
      }
      return;
    }
    if (own && !name.trim()) {
      setStep(0);
      setMessage('Al curso le falta el nombre.');
      return;
    }
    setBusy(true);
    try {
      if (own) await send(`/courses/${course}/details`, { name, ...assignment }, 'PUT');
      await send(`/courses/${course}`, { replaces: version, content: checked.data }, 'PUT');
      forgetDraft(course);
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
    change(() => ({ lessons: next }));
  });
  const questionList = list('questions', questions, (next) => {
    // Nobody chose another number, so it follows how many there are.
    const same = minCorrect === usual(questions.length);
    const right = same ? usual(next.length) : Math.min(minCorrect, Math.max(next.length, 1));
    change(() => ({ questions: next, minCorrect: right }));
  });

  if (looking) {
    return (
      <Preview
        course={{ lessons, questions, minCorrect }}
        name={name || title}
        onClose={() => {
          setLooking(false);
        }}
      />
    );
  }

  const steps = titles.slice(0, own ? 3 : 2);
  const last = step === steps.length - 1;
  return (
    <Shell>
      <Back to="/ajustes/induccion" />
      <h1>{title}</h1>
      <p className="muted">{hint}</p>
      {kept && (
        <p className="row spread">
          <span className="grow">Seguís donde quedaste.</span>
          <button
            className="link"
            onClick={() => {
              forgetDraft(course);
              setKept(undefined);
              setChanged(false);
              setDraft(fresh());
            }}
          >
            Descartar los cambios
          </button>
        </p>
      )}
      <nav className="parts" aria-label="Pasos">
        {steps.map((one, index) => (
          <button
            key={one}
            aria-current={index === step ? 'step' : undefined}
            onClick={() => {
              setStep(index);
            }}
          >
            <span>{index + 1}</span> {one}
          </button>
        ))}
      </nav>

      {step === 0 && (
        <>
          {own && (
            <label>
              Nombre del curso
              <input
                value={name}
                maxLength={80}
                onChange={(event) => {
                  const next = event.target.value;
                  change(() => ({ name: next }));
                }}
              />
            </label>
          )}
          <ol className="editor">
            {lessons.map((item, index) => (
              <Item
                key={item.key}
                index={index}
                title={item.title || 'Lección sin título'}
                note={noteOf(item, coming[item.key])}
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
                  coming={coming[item.key]}
                  onChange={(part) => {
                    changeLesson(item.key, part);
                  }}
                  onFile={(kind, file) => void addFile(item.key, kind, file)}
                  onSpeak={
                    speech
                      ? () =>
                          void bring(item.key, 'voice', async () => {
                            const text = spoken(item);
                            return (await send('/course-speech', { text })).json();
                          })
                      : undefined
                  }
                />
              </Item>
            ))}
          </ol>
          {lessons.length < 20 && (
            <button
              className="pill gray"
              onClick={() => {
                lessonList.add(newLesson());
              }}
            >
              Agregar una lección
            </button>
          )}
        </>
      )}

      {step === 1 && (
        <>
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
                    change((before) => ({
                      questions: before.questions.map((one, i) => (i === index ? next : one)),
                    }));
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
          <label>
            ¿Cuántas de las {questions.length} hay que acertar?
            <select
              value={minCorrect}
              onChange={(event) => {
                const next = Number(event.target.value);
                change(() => ({ minCorrect: next }));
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
                const next = Number(event.target.value);
                change(() => ({ validDays: next }));
              }}
            />
          </label>
        </>
      )}

      {step === 2 && own && (
        <>
          <AssignmentFields
            value={assignment}
            catalog={own.catalog}
            onChange={(next: Assignment) => {
              change(() => ({ assignment: next }));
            }}
          />
          <Remove course={own.course} />
        </>
      )}

      <p className="error" role="alert">
        {message}
      </p>
      <div className="stack">
        {/* Whoever comes to correct one thing does not need the other steps. */}
        {!last && (
          <button
            className={`pill ${version ? 'gray' : 'main'}`}
            onClick={() => {
              setMessage('');
              setStep(step + 1);
              if (step === 0 && !start) setOpen({ list: 'questions', index: 0 });
              window.scrollTo(0, 0);
            }}
          >
            Seguir: {steps[step + 1]?.toLowerCase()}
          </button>
        )}
        {(last || version > 0) && (
          <button className="pill main" disabled={busy} onClick={() => void publish()}>
            Publicar
          </button>
        )}
        <button
          className="link"
          onClick={() => {
            setLooking(true);
          }}
        >
          Ver cómo queda
        </button>
      </div>
    </Shell>
  );
}

function noteOf({ media }: Lesson, coming: number | 'voice' | undefined): string | undefined {
  if (coming === 'voice') return 'Creando la voz…';
  if (coming !== undefined) return `Subiendo: ${coming} %`;
  if (!media) return undefined;
  if (media.kind === 'video') return 'Con video';
  return media.says ? 'Con voz automática' : 'Con audio';
}

interface ItemProps {
  index: number;
  title: string;
  /** What is happening with its file. */
  note?: string | undefined;
  open: boolean;
  onToggle: () => void;
  onRaise: () => void;
  /** Missing on the only one left. */
  onRemove: (() => void) | undefined;
  children: ReactNode;
}

function Item({ index, title, note, open, onToggle, onRaise, onRemove, children }: ItemProps) {
  return (
    <li>
      <button className="line" aria-expanded={open} onClick={onToggle}>
        <span className="number">{index + 1}</span>
        <b className="grow">
          {title}
          {note && <small>{note}</small>}
        </b>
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

interface LessonProps {
  lesson: Written;
  coming: number | 'voice' | undefined;
  onChange: (part: Partial<Lesson>) => void;
  onFile: (kind: Media['kind'], file: File) => void;
  /** Missing where there is no automatic voice. */
  onSpeak: (() => void) | undefined;
}

/** The title and what it teaches. What few people need stays closed. */
function LessonFields({ lesson, coming, onChange, onFile, onSpeak }: LessonProps) {
  const { key, media, picture, doTip, dontTip } = lesson;
  const text = (name: 'title' | 'doTip' | 'dontTip', max: number) => ({
    value: lesson[name],
    maxLength: max,
    onChange: (event: { target: { value: string } }) => {
      onChange({ [name]: event.target.value });
    },
  });
  const pick = (kind: Media['kind'], label: string, accept: string) => (
    <label className="pill gray pick">
      <Icon name={kind === 'video' ? 'video' : 'sound'} /> {label}
      <input
        type="file"
        accept={accept}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          // The same file can be chosen again after a problem.
          event.target.value = '';
          if (file) onFile(kind, file);
        }}
      />
    </label>
  );
  const old = media?.says !== undefined && media.says !== spoken(lesson);
  const names: Record<string, string> = { ...pictureNames, ...situationNames };
  return (
    <>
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
            onChange({ text: event.target.value });
          }}
        />
      </label>

      {coming !== undefined ? (
        <p role="status" className="stack">
          {coming === 'voice' ? 'Creando la voz…' : 'Subiendo. Podés seguir escribiendo.'}
          <progress max={100} {...(coming !== 'voice' && { value: coming })} />
        </p>
      ) : media ? (
        <div className="stack">
          {media.kind === 'video' ? (
            <video src={mediaAddress(media)} controls playsInline preload="metadata" />
          ) : (
            <audio key={media.id} src={mediaAddress(media)} controls preload="metadata" />
          )}
          {old && (
            <p className="bad">Cambiaste el texto, y la voz dice lo de antes. Creala otra vez.</p>
          )}
          <div className="links">
            {old && onSpeak && (
              <button className="link" onClick={onSpeak}>
                Crear la voz otra vez
              </button>
            )}
            <button
              className="link"
              onClick={() => {
                onChange({ media: undefined });
                // What is published stays there. If this fails, it only takes some space.
                send(`/course-media/${media.id}`, undefined, 'DELETE').catch(() => undefined);
              }}
            >
              {media.kind === 'video' ? 'Quitar el video' : 'Quitar el audio'}
            </button>
          </div>
        </div>
      ) : (
        <div className="picks">
          {pick('video', 'Subir un video', 'video/mp4,video/quicktime,video/webm')}
          {pick('audio', 'Subir un audio', 'audio/*')}
          {onSpeak && (
            <button
              className="pill gray pick"
              disabled={!lesson.title && !lesson.text}
              onClick={onSpeak}
            >
              <Icon name="sound" /> Convertir en voz
            </button>
          )}
        </div>
      )}

      {media?.kind !== 'video' && (
        <details className="more">
          <summary>Dibujo: {names[picture]?.toLowerCase()}</summary>
          <div className="stack">
            <PictureInput
              title="Dibujo"
              name={key}
              value={picture}
              onChange={(next) => {
                onChange({ picture: next });
              }}
            />
            <SituationInput
              name={key}
              value={picture}
              onChange={(next) => {
                onChange({ picture: next });
              }}
            />
          </div>
        </details>
      )}
      <details className="more" open={Boolean(doTip || dontTip) || undefined}>
        <summary>Qué hacer y qué no (opcional)</summary>
        <div className="stack">
          <label>
            Qué hacer
            <input {...text('doTip', 160)} />
          </label>
          <label>
            Qué no hacer
            <input {...text('dontTip', 160)} />
          </label>
        </div>
      </details>
    </>
  );
}

function QuestionFields({
  question,
  name,
  onChange,
}: {
  question: Question;
  /** Tells the choices of one question from those of the next. */
  name: string;
  onChange: (next: Question) => void;
}) {
  const { text, options, answer } = question;
  return (
    <>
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
