import { dayOf, decide } from '@radarepp/rules';
import {
  type Check,
  type Connection,
  type EntryInput,
  type EntryReason,
  type GatePerson,
  isOfStation,
  isSeen,
  LIST_HOURS,
  passedWithAlert,
  type Picture,
  reasonText,
  type Seen,
  type TrainingPicture,
} from '@radarepp/schema';
import { type RefObject, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { field, Form } from '../Form.js';
import { Sign } from '../signs.js';
import { hoursOf, KeptPhoto } from './Checking.js';
import { Example, Guide } from './Guide.js';
import { fingerprint } from './fingerprint.js';
import { type List, pinField } from './Gate.js';
import { tryPin } from './pin.js';
import { cropPerson, look, takePicture } from './recognizer.js';
import { Camera, useReader } from './Scanner.js';
import { saveEntry } from './store.js';
import { confirmFace, keepPicture } from './sync.js';

interface Props {
  connection: Connection;
  list: List | undefined;
  onHold: (id: string | undefined) => void;
  onChange: (now?: boolean) => Promise<void>;
}

/** Seconds to step back and be seen, and then to show what is missing. */
const STILL = 10;
const SHOW = 10;
/** Seconds to answer for what the camera does not recognize. */
const ANSWER = 20;
/** Seconds each answer stays on the screen. */
const STAYS = { go: 4, warn: 8, stop: 20 };
const SAME_BADGE = 5000;
/** Each picture of a face costs, so they are few and spread over the time. */
const FACE_TRIES = 5;
const FACE_EVERY = 3000;

export type Target = Picture | 'face';

/** Something to look for, and what happens without it. */
interface Item {
  target: Target;
  name: string;
  check: Check;
}

interface Scan {
  entry: EntryInput;
  person: GatePerson | undefined;
}

/** A picture to teach the model. It waits here, and leaves only with a reason. */
interface Evidence {
  picture: Blob;
  person: [number, number, number, number];
  saw: Seen[];
  why?: TrainingPicture['why'];
}

type Step =
  | { at: 'ready' }
  | { at: 'asking'; scan: Scan & { person: GatePerson }; items: Item[]; next: Item[] }
  | { at: 'looking'; scan: Scan & { person: GatePerson }; items: Item[]; unsure: Item[] }
  | { at: 'done'; scan: Scan; saved: boolean; evidence: Evidence | undefined };

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

/** The plant chooses for the equipment. A face that does not match always needs the guard. */
function itemsOf(person: GatePerson, list: List): Item[] {
  const items: Item[] = [];
  for (const { name, picture } of person.equipment) {
    const check = list.checks[picture];
    if (!check) continue;
    // To the camera two helmets are the same. A person answers for each thing.
    if (items.some((one) => one.target === picture && (isSeen(picture) || one.name === name)))
      continue;
    items.push({ target: picture, name, check });
  }
  if (person.face) items.push({ target: 'face', name: 'Tu cara', check: 'block' });
  return items;
}

export const isLooked = (target: Target) => target === 'face' || isSeen(target);

/** Scans a badge, looks at the person, and says if they pass. */
export function Station({ connection, list, onHold, onChange }: Props) {
  const [step, setStep] = useState<Step>({ at: 'ready' });
  const video = useRef<HTMLVideoElement>(null);
  const seen = useRef({ code: '', until: 0 });

  async function scan(code: string) {
    if (!list || step.at === 'asking' || step.at === 'looking') return;
    const badge = await fingerprint(code);
    const person = list.people.find((one) => one.badge === badge);
    const at = new Date(Date.now() + list.behind);
    const old = hoursOf(list, at.getTime()) >= LIST_HOURS;
    const decision = person
      ? decide(person, dayOf(at))
      : { passes: false, reasons: [{ code: 'unknown_badge' as const }] };
    const entry: EntryInput = {
      id: crypto.randomUUID(),
      personId: person?.id ?? null,
      passed: decision.passes && !old,
      reasons: decision.passes && old ? [{ code: 'not_confirmed' }] : decision.reasons,
      scannedAt: at.toISOString(),
      listMadeAt: list.madeAt,
    };
    const items = person && entry.passed ? itemsOf(person, list) : [];
    if (!person || items.length === 0) {
      await decideOn({ entry, person });
      return;
    }
    const { asked = [], looked = [] } = Object.groupBy(items, (item) =>
      isLooked(item.target) ? 'looked' : 'asked',
    );
    const next = { entry, person };
    // First what is answered on the screen, before stepping back.
    if (asked.length > 0) setStep({ at: 'asking', scan: next, items: asked, next: looked });
    else setStep({ at: 'looking', scan: next, items: looked, unsure: [] });
  }

  async function decideOn(next: Scan, evidence?: Evidence) {
    onHold(next.entry.id);
    const saved = await saveEntry(next.entry).then(
      () => true,
      () => false,
    );
    setStep({ at: 'done', scan: next, saved, evidence });
  }

  /** What was not confirmed or not seen decides, and stays written. */
  function finish(
    scan: Scan,
    unsure: Item[],
    missing: Item[],
    { camera, face, evidence }: Answered,
  ) {
    const equipment = missing.filter(({ target }) => target !== 'face');
    const reasons: EntryReason[] = camera
      ? equipment.map(({ name }) => ({ code: 'equipment_not_seen', name }))
      : equipment.slice(0, 1).map(() => ({ code: 'camera_failed' }));
    reasons.unshift(
      ...unsure.map(({ name }) => ({ code: 'equipment_not_confirmed' as const, name })),
    );
    if (missing.length > equipment.length)
      reasons.push({ code: face ? 'face_not_matched' : 'face_not_checked' });
    const passed = [...unsure, ...missing].every(({ check }) => check !== 'block');
    // What it did not find is a doubt too, until someone looks at the picture.
    const doubted = evidence && camera && equipment.length > 0;
    void decideOn(
      { ...scan, entry: { ...scan.entry, passed, reasons } },
      doubted ? { ...evidence, why: 'doubt' } : evidence,
    );
  }

  const next = useCallback(() => {
    onHold(undefined);
    seen.current.until = Date.now() + SAME_BADGE;
    setStep({ at: 'ready' });
    void onChange();
  }, [onHold, onChange]);

  /** Without internet it is lost: a station does not keep pictures of people. */
  async function teach({ entry, person }: Scan, evidence?: Evidence) {
    if (!person || !evidence?.why) return;
    const { why, saw } = evidence;
    const picture = await cropPerson(evidence.picture, evidence.person);
    if (picture)
      await keepPicture(connection.token, person.id, { id: entry.id, why, saw }, picture);
  }

  useReader((code) => void scan(code));

  if (step.at === 'done') {
    return (
      <Answer
        key={step.scan.entry.id}
        scan={step.scan}
        saved={step.saved}
        looked={step.evidence !== undefined}
        onLetThrough={async (guard, wore) => {
          const { entry } = step.scan;
          const reasons: EntryReason[] = [...entry.reasons, { code: 'let_through', name: guard }];
          await decideOn(
            { ...step.scan, entry: { ...entry, passed: true, reasons } },
            step.evidence && wore ? { ...step.evidence, why: 'missed' } : step.evidence,
          );
        }}
        onNext={(mistaken) => {
          const { scan, evidence } = step;
          teach(scan, evidence && mistaken ? { ...evidence, why: 'wrong' } : evidence).catch(
            (error: unknown) => {
              console.warn('A picture was not kept', error);
            },
          );
          next();
        }}
      />
    );
  }
  return (
    <main className={`gate station ${step.at}`}>
      {step.at === 'ready' ? (
        <header>
          <h1>{list ? 'Escaneá tu carné' : 'Preparando la estación'}</h1>
          <p role="status">
            {list ? connection.phone : 'Falta la lista. Necesita internet un momento.'}
          </p>
        </header>
      ) : step.at === 'asking' ? (
        <Asking
          key={step.scan.entry.id}
          person={step.scan.person}
          items={step.items}
          onDone={(unsure) => {
            const { scan, next } = step;
            if (next.length > 0) setStep({ at: 'looking', scan, items: next, unsure });
            else finish(scan, unsure, [], { camera: true, face: true });
          }}
        />
      ) : (
        <Looking
          key={step.scan.entry.id}
          person={step.scan.person}
          items={step.items}
          video={video}
          token={connection.token}
          onDone={(missing, answered) => {
            finish(step.scan, step.unsure, missing, answered);
          }}
        />
      )}
      {step.at === 'ready' && list && <Guide list={list} />}
      <div className="view">
        <Camera
          picture={video}
          onCode={(code) => {
            if (!list || step.at !== 'ready') return;
            if (code === seen.current.code && Date.now() < seen.current.until) return;
            seen.current = { code, until: Infinity };
            void scan(code);
          }}
        />
      </div>
    </main>
  );
}

interface AskingProps {
  person: GatePerson;
  items: Item[];
  /** What the person does not have, or everything when nobody answered. */
  onDone: (unsure: Item[]) => void;
}

/** The person answers for what the camera does not recognize. */
function Asking({ person, items, onDone }: AskingProps) {
  const [choosing, setChoosing] = useState(false);
  const [lacks, setLacks] = useState<ReadonlySet<Item>>(new Set());
  const [left, setLeft] = useState(ANSWER);

  const giveUp = useEffectEvent(() => {
    onDone(items);
  });
  useEffect(() => {
    const until = Date.now() + ANSWER * 1000;
    const clock = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds > 0) return;
      clearInterval(clock);
      giveUp();
    }, 250);
    return () => {
      clearInterval(clock);
    };
  }, []);

  return (
    <>
      <header aria-live="polite">
        <h1>
          {choosing ? 'Tocá lo que te falta' : `${person.name.split(' ')[0] ?? ''}, ¿traés esto?`}
        </h1>
        <p>Quedan {left} segundos</p>
      </header>
      <div className="question">
        <ul className="wanted">
          {items.map((item) => {
            const lacking = lacks.has(item);
            const content = (
              <>
                <Sign tone={lacking ? 'stop' : 'do'} show={signOf(item)} size={96} />
                {item.name}
              </>
            );
            return (
              <li key={item.name}>
                {choosing ? (
                  <button
                    aria-pressed={lacking}
                    onClick={() => {
                      const next = new Set(lacks);
                      if (!next.delete(item)) next.add(item);
                      setLacks(next);
                    }}
                  >
                    {content}
                  </button>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>
        <div className="buttons">
          {choosing ? (
            <button
              className="pill main"
              disabled={lacks.size === 0}
              onClick={() => {
                onDone([...lacks]);
              }}
            >
              Seguir
            </button>
          ) : (
            <>
              <button
                className="pill main"
                onClick={() => {
                  onDone([]);
                }}
              >
                {items.length === 1 ? 'Sí' : 'Sí, traigo todo'}
              </button>
              <button
                className="pill gray"
                onClick={() => {
                  if (items.length === 1) onDone(items);
                  else setChoosing(true);
                }}
              >
                {items.length === 1 ? 'No' : 'Me falta algo'}
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}

const signOf = ({ target }: Item) => (target === 'face' ? 'person' : target);

/** Who ever answered. Otherwise the fault is of the station, not of the person. */
interface Answered {
  camera: boolean;
  face: boolean;
  evidence?: Evidence;
}

interface LookingProps {
  person: GatePerson;
  items: Item[];
  video: RefObject<HTMLVideoElement | null>;
  token: string;
  onDone: (missing: Item[], answered: Answered) => void;
}

/** Marks the equipment when two pictures in a row show it: a single one can be wrong. */
function Looking({ person, items, video, token, onDone }: LookingProps) {
  const [found, setFound] = useState<ReadonlySet<Target>>(new Set());
  const [left, setLeft] = useState(STILL + SHOW);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const all = new Set<Target>();
    const until = Date.now() + (STILL + SHOW) * 1000;
    const answered: Answered = { camera: false, face: false };
    const isAsked = (one: Seen) => items.some(({ target }) => target === one);
    let closed = false;
    const clock = setInterval(() => {
      setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    }, 250);

    const missing = () => items.filter(({ target }) => !all.has(target));
    const mark = (target: Target) => {
      all.add(target);
      setFound(new Set(all));
    };

    /** Takes a picture and asks, until it is done, there is no more time or it was enough. */
    async function repeat(
      pending: () => boolean,
      every: number,
      check: (picture: Blob) => Promise<void>,
      tries = Infinity,
    ) {
      while (!closed && pending() && tries > 0 && Date.now() < until) {
        try {
          const picture = video.current && (await takePicture(video.current));
          if (picture) {
            tries--;
            await check(picture);
          }
        } catch (error) {
          console.warn('The camera could not check', error);
        }
        if (pending()) await wait(every);
      }
    }

    async function run() {
      let before: Seen[] = [];
      await Promise.all([
        repeat(
          () => missing().some(({ target }) => target !== 'face'),
          300,
          async (picture) => {
            const last = before;
            before = [];
            const { equipment, doubts, details } = await look(picture);
            before = equipment;
            answered.camera = true;
            // Also when it stops seeing what it saw in the picture before.
            const doubted =
              doubts.some(isAsked) || last.some((one) => isAsked(one) && !before.includes(one));
            // The one of the doubt stays. Otherwise the last one, if the guard says it was wrong.
            if (person.training && details && (doubted || !answered.evidence?.why)) {
              answered.evidence = {
                picture,
                person: details.person,
                saw: equipment,
                ...(doubted && { why: 'doubt' }),
              };
            }
            for (const item of before) if (last.includes(item)) mark(item);
          },
        ),
        repeat(
          () => missing().some(({ target }) => target === 'face'),
          FACE_EVERY,
          async (picture) => {
            if (await confirmFace(token, person.id, picture)) mark('face');
            answered.face = true;
          },
          FACE_TRIES,
        ),
      ]);
      // Time to see the last mark.
      await wait(700);
      if (!closed) done.current(missing(), answered);
    }
    void run();
    return () => {
      closed = true;
      clearInterval(clock);
    };
  }, [items, person, video, token]);

  const missing = items.filter(({ target }) => !found.has(target));
  const show = left <= SHOW && missing.length > 0;
  return (
    <>
      <header aria-live="polite">
        <h1>
          {show ? `Mostrá ${wanted(missing)}` : `Hola, ${person.name.split(' ')[0] ?? person.name}`}
        </h1>
        <p>{show ? `Quedan ${left} segundos` : 'Retrocedé a la marca y quedate quieto'}</p>
      </header>
      <ul className="wanted">
        {items.map((item) => (
          <li key={item.target} className={found.has(item.target) ? 'found' : ''}>
            <Sign
              tone={found.has(item.target) ? 'go' : 'do'}
              show={found.has(item.target) ? 'check' : signOf(item)}
              size={64}
              label={found.has(item.target) ? 'Listo' : 'Falta'}
            />
            {item.name}
          </li>
        ))}
      </ul>
      {show && (
        <Example
          asked={items.map(({ target }) => target)}
          missing={missing.map(({ target }) => target)}
        />
      )}
    </>
  );
}

/** "tu casco y tu cara" */
const wanted = (items: Item[]) =>
  new Intl.ListFormat('es').format(
    items.map(({ target, name }) => (target === 'face' ? 'tu cara' : `tu ${name.toLowerCase()}`)),
  );

const titles = { go: 'Pasa', warn: 'Pasa, con aviso', stop: 'No pasa' };

function Answer(props: {
  scan: Scan;
  saved: boolean;
  /** There is a picture that could teach the model. */
  looked: boolean;
  onLetThrough: (guard: string, wore: boolean) => Promise<void>;
  onNext: (mistaken: boolean) => void;
}) {
  const { scan, saved, looked, onLetThrough, onNext } = props;
  const { entry, person } = scan;
  const [guard, setGuard] = useState(false);
  const [mistaken, setMistaken] = useState(false);
  const allowed = entry.reasons.some(({ code }) => code === 'let_through');
  const tone = !entry.passed ? 'stop' : passedWithAlert(entry) && !allowed ? 'warn' : 'go';
  // Only against the station. Without induction or with an old list, the guard uses the phone.
  const mayLet = !entry.passed && entry.reasons.every(isOfStation);

  const leave = useEffectEvent(() => {
    onNext(mistaken);
  });
  useEffect(() => {
    if (guard) return;
    const timer = setTimeout(() => {
      leave();
    }, STAYS[tone] * 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [guard, tone]);

  return (
    <main className={`decision station ${tone}`} aria-live="assertive">
      <div className="answer">
        <Sign
          tone={tone}
          show={({ go: 'check', warn: 'exclamation', stop: 'cross' } as const)[tone]}
          size={180}
        />
        <h1>{titles[tone]}</h1>
      </div>
      <div className="facts">
        {person && (
          <div className="who">
            <KeptPhoto person={person} />
            <span>
              <h2>{person.name}</h2>
              <p>{person.detail}</p>
            </span>
          </div>
        )}
        {entry.reasons.length > 0 && (
          <ul>
            {entry.reasons.map((reason) => (
              <li key={reasonText(reason)}>{reasonText(reason)}</li>
            ))}
          </ul>
        )}
        {!saved && <p role="alert">No se pudo guardar. Avisale al guarda.</p>}
        {tone === 'warn' && <p>Le avisamos al encargado.</p>}
        {tone === 'stop' && !guard && <p className="big">Buscá al guarda.</p>}
        {looked &&
          entry.passed &&
          !allowed &&
          (mistaken ? (
            <p role="status">Gracias. Vamos a revisar esa foto.</p>
          ) : (
            <button
              className="link"
              onClick={() => {
                setMistaken(true);
              }}
            >
              La estación se equivocó
            </button>
          ))}
        {guard ? (
          <Form
            action="Dejar pasar"
            onSubmit={async (data) => {
              const problem = await tryPin(field(data, 'pin'));
              if (problem) return problem;
              setGuard(false);
              await onLetThrough(field(data, 'guard').trim(), data.has('wore'));
              return undefined;
            }}
          >
            <label>
              Nombre del guarda
              <input name="guard" minLength={2} maxLength={80} autoComplete="off" required />
            </label>
            <label>
              PIN
              <input name="pin" {...pinField} />
            </label>
            {looked && entry.reasons.some(({ code }) => code === 'equipment_not_seen') && (
              <label className="accept">
                <input type="checkbox" name="wore" />
                <span>Sí traía el equipo: la cámara no lo vio</span>
              </label>
            )}
            <button
              type="button"
              className="link"
              onClick={() => {
                onNext(false);
              }}
            >
              No entra
            </button>
          </Form>
        ) : (
          mayLet && (
            <button
              className="pill gray"
              onClick={() => {
                setGuard(true);
              }}
            >
              Soy el guarda
            </button>
          )
        )}
      </div>
    </main>
  );
}
