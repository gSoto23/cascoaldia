import { dayOf, decide } from '@radarepp/rules';
import {
  type Connection,
  type EntryInput,
  type EntryReason,
  type GatePerson,
  LIST_HOURS,
  reasonText,
} from '@radarepp/schema';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Photo } from '../Photo.js';
import { Sign } from '../signs.js';
import { fingerprint } from './fingerprint.js';
import type { List } from './Gate.js';
import { Camera, useReader } from './Scanner.js';
import { photo, saveEntry } from './store.js';

interface Props {
  connection: Connection;
  /** Absent until the first one arrives. */
  list: List | undefined;
  waiting: number;
  online: boolean;
  /** This entry may still change: it is not sent yet. */
  onHold: (id: string | undefined) => void;
  /** Sends what waits. With `true`, also brings the list again. */
  onChange: (now?: boolean) => Promise<void>;
}

/** The badge is often still in front of the camera when the guard touches the button. */
const SAME_BADGE = 3000;

interface Result {
  entry: EntryInput;
  person: GatePerson | undefined;
  /** Hours of a list that may be wrong by now. */
  old: number | undefined;
}

/** Scans, says if the person passes, and remembers it. */
export function Checking({ connection, list, waiting, online, onHold, onChange }: Props) {
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const now = useNow();
  /** What the camera read last, so one look is one entry. */
  const seen = useRef({ code: '', until: 0 });

  function look(code: string) {
    if (code === seen.current.code && Date.now() < seen.current.until) return;
    seen.current = { code, until: Infinity };
    void check(code);
  }

  async function check(code: string) {
    if (!list) return;
    const badge = await fingerprint(code);
    const person = list.people.find((one) => one.badge === badge);
    const at = new Date(Date.now() + list.behind);
    const hours = hoursOf(list, at.getTime());
    const old = hours >= LIST_HOURS ? hours : undefined;
    const decision = person
      ? decide(person, dayOf(at))
      : { passes: false, reasons: [{ code: 'unknown_badge' as const }] };
    const unsure: EntryReason[] = [{ code: 'not_confirmed' }];
    await show({
      person,
      old,
      entry: {
        id: crypto.randomUUID(),
        personId: person?.id ?? null,
        // With an old list nobody passes until the manager says so.
        passed: decision.passes && !old,
        reasons: decision.passes && old ? unsure : decision.reasons,
        scannedAt: at.toISOString(),
        listMadeAt: list.madeAt,
      },
    });
  }

  /** Saved before showing it, so closing the app does not lose it. */
  async function show(next: Result) {
    onHold(next.entry.id);
    try {
      await saveEntry(next.entry);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setResult(next);
  }

  async function finish(change?: Partial<EntryInput>) {
    if (result && change) await saveEntry({ ...result.entry, ...change });
    onHold(undefined);
    seen.current.until = Date.now() + SAME_BADGE;
    setResult(undefined);
    await onChange();
  }

  useReader((code) => void check(code));

  if (result) {
    return (
      <Verdict result={result}>
        {failed && (
          <p role="alert">No se pudo guardar en el celular. Anotá este ingreso en papel.</p>
        )}
        <Actions result={result} onChange={show} onFinish={finish} onList={() => onChange(true)} />
      </Verdict>
    );
  }

  const hours = list ? hoursOf(list, now + list.behind) : 0;
  return (
    <main className="gate">
      <header>
        <h1>{connection.phone}</h1>
        <p role="status">
          {online ? 'Con señal' : 'Sin señal: seguí escaneando'}
          {waiting > 0 && `. ${waiting} por enviar`}
        </p>
      </header>
      {hours >= LIST_HOURS && (
        <p className="old" role="alert">
          <Sign tone="warn" show="exclamation" size={34} />
          La lista tiene {hours} horas. Confirmá cada ingreso con el administrador.
        </p>
      )}
      {list ? (
        <>
          <Camera onCode={look} />
          <footer>
            <p>Poné el carné frente a la cámara, o usá el lector USB.</p>
            <button className="link" onClick={() => void onChange(true)}>
              Lista de {ago(now + list.behind - Date.parse(list.madeAt))}: actualizar
            </button>
          </footer>
        </>
      ) : (
        <p>{online ? 'Bajando la lista…' : 'Falta la lista. Buscá señal un momento.'}</p>
      )}
    </main>
  );
}

export const hoursOf = (list: List, at: number) =>
  Math.floor((at - Date.parse(list.madeAt)) / 3_600_000);

function ago(milliseconds: number): string {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  return `hace ${Math.floor(minutes / 60)} h`;
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

/** Reads at two meters: a color, a sign and one or two words. */
function Verdict({ result, children }: { result: Result; children: ReactNode }) {
  const { entry, person, old } = result;
  const unsure = entry.reasons.some(({ code }) => code === 'not_confirmed');
  const tone = entry.passed ? 'go' : unsure ? 'warn' : 'stop';
  return (
    <main className={`decision ${tone}`} aria-live="assertive">
      <div className="answer">
        <Sign
          tone={tone}
          show={({ go: 'check', warn: 'exclamation', stop: 'cross' } as const)[tone]}
          size={112}
        />
        <h1>{{ go: 'Pasa', warn: 'Confirmá', stop: 'No pasa' }[tone]}</h1>
      </div>
      <div className="facts">
        {person && (
          <div className="who">
            <KeptPhoto key={person.id} person={person} />
            <span>
              <h2>{person.name}</h2>
              <p>{person.detail}</p>
            </span>
          </div>
        )}
        {!unsure && entry.reasons.length > 0 && (
          <ul>
            {entry.reasons.map((reason) => (
              <li key={reasonText(reason)}>{reasonText(reason)}</li>
            ))}
          </ul>
        )}
        {old && <p>La lista tiene {old} horas. Llamá al administrador antes de decidir.</p>}
        {children}
      </div>
    </main>
  );
}

interface ActionsProps {
  result: Result;
  onChange: (next: Result) => Promise<void>;
  onFinish: (change?: Partial<EntryInput>) => Promise<void>;
  onList: () => Promise<void>;
}

function Actions({ result, onChange, onFinish, onList }: ActionsProps) {
  const { entry, person, old } = result;
  if (!person) {
    return (
      <>
        <p>Puede ser un carné anulado, o de alguien nuevo.</p>
        <button className="pill" onClick={() => void onFinish()}>
          Siguiente
        </button>
        <button className="pill gray" onClick={() => void onFinish().then(onList)}>
          Actualizar la lista y escanear otra vez
        </button>
      </>
    );
  }
  const other = entry.reasons.some(({ code }) => code === 'other_person');
  return (
    <>
      {old && !other ? (
        <>
          <button className="pill" onClick={() => void onFinish({ passed: true })}>
            El administrador dijo que pasa
          </button>
          <button className="pill gray" onClick={() => void onFinish()}>
            No entra
          </button>
        </>
      ) : (
        <button className="pill" onClick={() => void onFinish()}>
          {entry.passed ? 'Es la persona: entra' : 'Siguiente'}
        </button>
      )}
      {!other && (
        <button
          className={entry.passed ? 'pill gray' : 'link'}
          onClick={() =>
            void onChange({
              ...result,
              entry: { ...entry, passed: false, reasons: [{ code: 'other_person' }] },
            })
          }
        >
          No es la persona de la foto
        </button>
      )}
    </>
  );
}

/** From the phone, not from the server. */
export function KeptPhoto({ person }: { person: GatePerson }) {
  const [source, setSource] = useState('');
  const { photoId } = person;
  useEffect(() => {
    let address = '';
    let closed = false;
    if (photoId) {
      void photo(photoId).then((blob) => {
        if (!blob || closed) return;
        address = URL.createObjectURL(blob);
        setSource(address);
      });
    }
    return () => {
      closed = true;
      URL.revokeObjectURL(address);
    };
  }, [photoId]);
  if (!source) return <Photo person={{ ...person, photoId: null }} size={132} />;
  return <img className="photo" src={source} alt={`Foto de ${person.name}`} />;
}
