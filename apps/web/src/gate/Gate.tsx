import type { Connection } from '@radarepp/schema';
import { useCallback, useEffect, useRef, useState } from 'react';
import { field, Form } from '../Form.js';
import { Screen } from '../signs.js';
import { Checking } from './Checking.js';
import { Station } from './Station.js';
import { savePin, tryPin } from './pin.js';
import { Camera } from './Scanner.js';
import { entries, recall } from './store.js';
import { readModel } from './recognizer.js';
import { connect, Refused, report, sync } from './sync.js';
import { base } from '../base.js';

/** Without being touched for this long, it asks for the PIN again. */
const LOCK_AFTER = 30 * 60_000;
const SYNC_EVERY = 60_000;

export type List = NonNullable<Awaited<ReturnType<typeof recall<'list'>>>>;

interface Kept {
  connection?: Connection | undefined;
  hasPin: boolean;
  list?: List | undefined;
  /** How many entries the server does not have yet. */
  waiting: number;
}

const recallAll = async (): Promise<Kept> => {
  const [connection, pin, list, waiting] = await Promise.all([
    recall('connection'),
    recall('pin'),
    recall('list'),
    entries(),
  ]);
  return { connection, hasPin: pin !== undefined, list, waiting: waiting.length };
};

/** The phone of a guard, or a station. It has no account, and works without signal. */
export function Gate({ station = false }: { station?: boolean }) {
  const [kept, setKept] = useState<Kept>();
  const [online, setOnline] = useState(navigator.onLine);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(() => location.hash.slice(1));
  const [again, setAgain] = useState(false);
  const [message, setMessage] = useState('');
  const touched = useRef(0);
  /** The entry on the screen, which may still change. */
  const held = useRef<string>(undefined);
  const camera = useRef<boolean>(null);

  const hold = useCallback((id: string | undefined) => {
    held.current = id;
  }, []);

  const refresh = useCallback(
    async (now = false) => {
      try {
        if (await sync(() => held.current, now)) setOnline(true);
      } catch (error) {
        setOnline(false);
        if (error instanceof Refused) {
          setOpen(false);
          setMessage(`El administrador desconectó ${station ? 'esta estación' : 'este celular'}.`);
        }
      }
      setKept(await recallAll());
    },
    [station],
  );

  useEffect(() => {
    void recallAll().then(setKept);
    prepareToInstall(station);
  }, [station]);

  // Also while it is locked, so nothing waits for someone to write the PIN.
  const connected = Boolean(kept?.connection);
  useEffect(() => {
    if (!connected) return;
    const run = async () => {
      await refresh();
      await report(
        station
          ? { kind: 'station', camera: camera.current, model: await readModel() }
          : { kind: 'phone', camera: null, model: null },
      ).catch((error: unknown) => {
        console.warn('The server does not know how this is doing', error);
      });
    };
    const back = () => void refresh(true);
    const lost = () => {
      setOnline(false);
    };
    void run();
    const timer = setInterval(() => void run(), SYNC_EVERY);
    addEventListener('online', back);
    addEventListener('offline', lost);
    return () => {
      clearInterval(timer);
      removeEventListener('online', back);
      removeEventListener('offline', lost);
    };
  }, [connected, refresh, station]);

  useEffect(() => {
    if (!open) return;
    const touch = () => {
      touched.current = Date.now();
    };
    const check = () => {
      if (Date.now() - touched.current > LOCK_AFTER) setOpen(false);
    };
    touch();
    const timer = setInterval(check, 30_000);
    addEventListener('pointerdown', touch);
    addEventListener('keydown', touch);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      removeEventListener('pointerdown', touch);
      removeEventListener('keydown', touch);
      document.removeEventListener('visibilitychange', check);
    };
  }, [open]);

  if (!kept) return null;
  const { connection, hasPin, list, waiting } = kept;

  if (code || again || !connection) {
    return (
      <Connect
        code={code}
        current={connection}
        station={station}
        message={message}
        onCode={setCode}
        onCancel={() => {
          setCode('');
          setAgain(false);
        }}
        onDone={async () => {
          setCode('');
          setAgain(false);
          setMessage('');
          setOpen(false);
          setKept(await recallAll());
          await refresh(true);
        }}
      />
    );
  }
  if (!station && !hasPin) {
    return (
      <NewPin
        plant={connection.plant}
        onDone={async () => {
          setKept(await recallAll());
          setOpen(true);
        }}
      />
    );
  }
  const shared = {
    connection,
    list,
    onHold: hold,
    onChange: refresh,
  };
  // After a power cut it goes on by itself: nobody has to be there.
  if (station) {
    return (
      <Station
        {...shared}
        onCamera={(works) => {
          camera.current = works;
        }}
      />
    );
  }
  if (!open) {
    return (
      <Locked
        phone={connection.phone}
        onOpen={() => {
          setOpen(true);
        }}
        onForgotten={() => {
          setAgain(true);
        }}
      />
    );
  }
  return <Checking {...shared} waiting={waiting} online={online} />;
}

/** Lets the phone open it without signal, and add it to its apps. */
function prepareToInstall(station: boolean) {
  if (!station) {
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = `${base}/porteria.webmanifest`;
    document.head.append(manifest);
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/sw.js', { scope: `${base}/${station ? 'estacion' : 'porteria'}` })
      .catch((error: unknown) => {
        console.warn('Without a service worker, it opens only with signal', error);
      });
  }
}

interface ConnectProps {
  /** From the address or from the camera. Empty until there is one. */
  code: string;
  current: Connection | undefined;
  station: boolean;
  message: string;
  onCode: (code: string) => void;
  onCancel: () => void;
  onDone: () => Promise<void>;
}

/** Waits for a touch, so an app that only previews the link does not use it up. */
function Connect({ code, current, station, message, onCode, onCancel, onDone }: ConnectProps) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    setError('');
    try {
      await connect(code);
      // The phone keeps what it erases without asking, unless the browser agrees.
      void navigator.storage.persist();
      history.replaceState(null, '', location.pathname);
      await onDone();
    } catch (problem) {
      setBusy(false);
      setError(
        problem instanceof Refused
          ? 'Ese código ya no sirve. Pedile otro al administrador.'
          : 'No hay conexión con el servidor. Intentá de nuevo.',
      );
    }
  }

  if (code) {
    return (
      <Screen scene="helmet">
        <h1>Conectar {station ? 'esta estación' : 'este celular'}</h1>
        <p className="big">
          Va a servir para revisar {station ? 'carnés y equipo' : 'carnés en la portería'}, aunque
          no haya señal.
          {current && ` Ya está conectado como ${current.phone}: se cambia por el nuevo.`}
        </p>
        <p className="error" role="alert">
          {error}
        </p>
        <button className="pill main" disabled={busy} onClick={() => void accept()}>
          Conectar
        </button>
        <button
          className="pill gray"
          onClick={() => {
            history.replaceState(null, '', location.pathname);
            setError('');
            onCancel();
          }}
        >
          {current ? 'Dejarlo como está' : 'Escanear otro código'}
        </button>
      </Screen>
    );
  }
  return (
    <main className="gate">
      <header>
        <h1>Conectá {station ? 'esta estación' : 'este celular'}</h1>
        <p role="status">{message || 'Escaneá el código que te muestra el administrador.'}</p>
      </header>
      <Camera
        onCode={(text) => {
          const [address = '', secret] = text.split('#');
          if (secret && address.endsWith('/porteria')) onCode(secret);
        }}
      />
      {current && (
        <button className="pill" onClick={onCancel}>
          Volver
        </button>
      )}
    </main>
  );
}

const pinField = {
  type: 'password',
  inputMode: 'numeric',
  autoComplete: 'off',
  pattern: '[0-9]{4}',
  maxLength: 4,
  title: '4 números',
  required: true,
} as const;

interface NewPinProps {
  plant: string;
  onDone: () => Promise<void>;
}

function NewPin({ plant, onDone }: NewPinProps) {
  return (
    <Screen scene="lock">
      <h1>Elegí un PIN</h1>
      <p>
        Listo: este celular quedó conectado con {plant}. El PIN lo abre cada día, y si el celular
        pasa media hora sin usarse.
      </p>
      <Form
        action="Guardar el PIN"
        onSubmit={async (data) => {
          const pin = field(data, 'pin');
          if (pin !== field(data, 'again')) return 'Los dos no son iguales.';
          await savePin(pin);
          await onDone();
          return undefined;
        }}
      >
        <label>
          PIN de 4 números
          <input name="pin" {...pinField} />
        </label>
        <label>
          Repetilo
          <input name="again" {...pinField} />
        </label>
      </Form>
    </Screen>
  );
}

interface LockedProps {
  phone: string;
  onOpen: () => void;
  onForgotten: () => void;
}

function Locked({ phone, onOpen, onForgotten }: LockedProps) {
  return (
    <Screen scene="lock">
      <h1>{phone}</h1>
      <Form
        action="Abrir"
        onSubmit={async (data) => {
          const problem = await tryPin(field(data, 'pin'));
          if (!problem) onOpen();
          return problem;
        }}
      >
        <label>
          PIN
          <input name="pin" autoFocus {...pinField} />
        </label>
      </Form>
      <button className="link" onClick={onForgotten}>
        Lo olvidé: conectar de nuevo
      </button>
    </Screen>
  );
}
