import { dayOf, decide } from '@radarepp/rules';
import {
  type Check,
  type Connection,
  type EntryInput,
  type EntryReason,
  type GatePerson,
  isOfCamera,
  LIST_HOURS,
  passedWithAlert,
  reasonText,
  type Seen,
  STATION_SEES,
} from '@radarepp/schema';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { field, Form } from '../Form.js';
import { Sign } from '../signs.js';
import { hoursOf, KeptPhoto } from './Checking.js';
import { fingerprint } from './fingerprint.js';
import { type List, pinField } from './Gate.js';
import { tryPin } from './pin.js';
import { look, takePicture } from './recognizer.js';
import { Camera, useReader } from './Scanner.js';
import { saveEntry } from './store.js';
import { confirmFace } from './sync.js';

interface Props {
  connection: Connection;
  list: List | undefined;
  onHold: (id: string | undefined) => void;
  onChange: (now?: boolean) => Promise<void>;
}

/** Seconds to step back and be seen, and then to show what is missing. */
const STILL = 10;
const SHOW = 10;
/** Seconds each answer stays on the screen. */
const STAYS = { go: 4, warn: 8, stop: 20 };
const SAME_BADGE = 5000;
/** Each picture of a face costs, so they are few and spread over the time. */
const FACE_TRIES = 5;
const FACE_EVERY = 3000;

type Target = Seen | 'face';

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
type Step =
  | { at: 'ready' }
  | { at: 'looking'; scan: Scan & { person: GatePerson }; items: Item[] }
  | { at: 'done'; scan: Scan; saved: boolean };

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

const isSeen = (picture: string): picture is Seen =>
  (STATION_SEES as readonly string[]).includes(picture);

/** The plant chooses for the equipment. A face that does not match always needs the guard. */
function itemsOf(person: GatePerson, list: List): Item[] {
  const items: Item[] = [];
  for (const { name, picture } of person.equipment) {
    if (!isSeen(picture) || list.checks[picture] === 'off') continue;
    if (items.some(({ target }) => target === picture)) continue;
    items.push({ target: picture, name, check: list.checks[picture] });
  }
  if (person.face) items.push({ target: 'face', name: 'Tu cara', check: 'block' });
  return items;
}

/** Scans a badge, looks at the person, and says if they pass. Nobody touches it. */
export function Station({ connection, list, onHold, onChange }: Props) {
  const [step, setStep] = useState<Step>({ at: 'ready' });
  const video = useRef<HTMLVideoElement>(null);
  const seen = useRef({ code: '', until: 0 });

  async function scan(code: string) {
    if (!list || step.at === 'looking') return;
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
    if (person && items.length > 0) {
      setStep({ at: 'looking', scan: { entry, person }, items });
    } else await decideOn({ entry, person });
  }

  async function decideOn(next: Scan) {
    onHold(next.entry.id);
    const saved = await saveEntry(next.entry).then(
      () => true,
      () => false,
    );
    setStep({ at: 'done', scan: next, saved });
  }

  /** What was not seen decides, and stays written. */
  function finishLooking(scan: Scan, missing: Item[], { camera, face }: Answered) {
    const equipment = missing.filter(({ target }) => target !== 'face');
    const reasons: EntryReason[] = camera
      ? equipment.map(({ name }) => ({ code: 'equipment_not_seen', name }))
      : equipment.slice(0, 1).map(() => ({ code: 'camera_failed' }));
    if (missing.length > equipment.length)
      reasons.push({ code: face ? 'face_not_matched' : 'face_not_checked' });
    const passed = missing.every(({ check }) => check !== 'block');
    void decideOn({ ...scan, entry: { ...scan.entry, passed, reasons } });
  }

  const next = useCallback(() => {
    onHold(undefined);
    seen.current.until = Date.now() + SAME_BADGE;
    setStep({ at: 'ready' });
    void onChange();
  }, [onHold, onChange]);

  useReader((code) => void scan(code));

  if (step.at === 'done') {
    return (
      <Answer
        key={step.scan.entry.id}
        scan={step.scan}
        saved={step.saved}
        onLetThrough={async (guard) => {
          const { entry } = step.scan;
          const reasons: EntryReason[] = [...entry.reasons, { code: 'let_through', name: guard }];
          await decideOn({ ...step.scan, entry: { ...entry, passed: true, reasons } });
        }}
        onNext={next}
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
      ) : (
        <Looking
          key={step.scan.entry.id}
          person={step.scan.person}
          items={step.items}
          video={video}
          token={connection.token}
          onDone={(missing, answered) => {
            finishLooking(step.scan, missing, answered);
          }}
        />
      )}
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

/** Who ever answered. Otherwise the fault is of the station, not of the person. */
interface Answered {
  camera: boolean;
  face: boolean;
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
    const answered = { camera: false, face: false };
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
            before = await look(picture);
            answered.camera = true;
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
        {items.map(({ target, name }) => (
          <li key={target} className={found.has(target) ? 'found' : ''}>
            <Sign
              tone={found.has(target) ? 'go' : 'do'}
              show={found.has(target) ? 'check' : target === 'face' ? 'person' : target}
              size={64}
              label={found.has(target) ? 'Listo' : 'Falta'}
            />
            {name}
          </li>
        ))}
      </ul>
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
  onLetThrough: (guard: string) => Promise<void>;
  onNext: () => void;
}) {
  const { scan, saved, onLetThrough, onNext } = props;
  const { entry, person } = scan;
  const [guard, setGuard] = useState(false);
  const allowed = entry.reasons.some(({ code }) => code === 'let_through');
  const tone = !entry.passed ? 'stop' : passedWithAlert(entry) && !allowed ? 'warn' : 'go';
  // Only against the camera. Without induction or with an old list, the guard uses the phone.
  const mayLet = !entry.passed && entry.reasons.every(isOfCamera);

  useEffect(() => {
    if (guard) return;
    const timer = setTimeout(onNext, STAYS[tone] * 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [guard, tone, onNext]);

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
        {guard ? (
          <Form
            action="Dejar pasar"
            onSubmit={async (data) => {
              const problem = await tryPin(field(data, 'pin'));
              if (problem) return problem;
              setGuard(false);
              await onLetThrough(field(data, 'guard').trim());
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
            <button type="button" className="link" onClick={onNext}>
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
