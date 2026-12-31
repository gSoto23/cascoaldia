import {
  examResultSchema,
  idNumberSchema,
  invitedSchema,
  joinSchema,
  FACE_VERSION,
  phoneTokenSchema,
  type Profile as Data,
  profileSchema,
  sizeKindsOf,
  listedSizes,
  type Sizes,
  type SizeKind,
  TERMS_VERSION,
  expiration,
  writtenIdNumber,
} from '@radarepp/schema';
import { type ChangeEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { ApiError, explainError, send, useData, useRepeated } from './api.js';
import { QrCode } from './Badge.js';
import { Course } from './Course.js';
import { CourseSign, CourseText } from './courses.js';
import { Entry } from './Entry.js';
import { ExpirationSign, ExpirationText } from './expiration.js';
import { EmergencyInputs, emergencyOf } from './EmergencyInputs.js';
import { field, Form } from './Form.js';
import { Footer } from './Footer.js';
import { IdNumberInput } from './IdNumber.js';
import { OwnRequests } from './OwnRequests.js';
import { OwnEquipment } from './OwnEquipment.js';
import { Logo, Mark } from './Logo.js';
import { initials, shrinkPhoto } from './Photo.js';
import {
  endLoan,
  forgetIdNumber,
  forgetJoin,
  forgetToken,
  joinToken,
  keepIdNumber,
  keepJoin,
  keepToken,
  knownIdNumber,
  lentFrom,
  profileToken,
} from './profile-token.js';
import { Screen } from './signs.js';
import { SizeInputs, sizesOf } from './SizeInputs.js';
import { Terms } from './Terms.js';
import { Worker } from './Worker.js';
import { base } from './base.js';

/** All a worker sees. The first time with a link or an approval, and then with cédula and PIN. */
export function Profile() {
  const [link, setLink] = useState(() => location.hash.slice(1));
  const [entered, setEntered] = useState(() => profileToken() !== '');
  const [joining, setJoining] = useState(() => joinToken() !== '');
  const [note, setNote] = useState('');

  /** The link served its purpose: the address stays without it, ready to be kept. */
  function closeLink() {
    history.replaceState(null, '', `${base}/perfil`);
    setLink('');
  }
  function enter(token: string) {
    keepToken(token);
    forgetJoin();
    setJoining(false);
    setNote('');
    setEntered(true);
  }
  const endJoin = useCallback((why: string) => {
    forgetJoin();
    setJoining(false);
    setNote(why);
  }, []);

  if (link) {
    return (
      <NewPin
        onDone={(token) => {
          closeLink();
          enter(token);
        }}
        onUsed={() => {
          closeLink();
          setNote(
            'Ese enlace ya se usó o venció. Si ya tenés PIN, entrá con él. Si no, pedí tu acceso.',
          );
        }}
      />
    );
  }
  if (!entered && joining) return <Joining onDone={enter} onEnd={endJoin} />;
  if (!entered) {
    return (
      <SignIn
        note={note}
        onDone={enter}
        onAsked={() => {
          setNote('');
          setJoining(true);
        }}
      />
    );
  }
  return (
    <Own
      onSignOut={(why) => {
        forgetToken();
        setNote(why);
        setEntered(false);
      }}
    />
  );
}

/** For the manager who lent their phone. */
function BackToRecord() {
  const record = lentFrom();
  return (
    record && (
      <a className="pill gray small" href={record} onClick={endLoan}>
        Volver al expediente
      </a>
    )
  );
}

/** A banner, and what follows small and centered: these are for a phone. */
function Page({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="whole">
      <main className="profile">
        <header className="hero">
          <div className="row">
            <Logo />
            <BackToRecord />
          </div>
          <h1>{title}</h1>
          <p>{text}</p>
          <Worker outfit={{ helmet: 'worn', vest: 'worn', gloves: 'worn', shoes: 'worn' }} />
        </header>
        {children}
      </main>
      <Footer />
    </div>
  );
}

const firstName = (name: string) => name.split(' ')[0] ?? name;

function PinInput({ name, label, isNew }: { name: string; label: string; isNew?: boolean }) {
  return (
    <label>
      {label}
      <input
        className="pin"
        name={name}
        type="password"
        inputMode="numeric"
        pattern="[0-9]{4}"
        title="Son 4 números"
        maxLength={4}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        required
      />
    </label>
  );
}

interface PinFormProps {
  path: string;
  onDone: (token: string) => void;
}

function PinForm({ path, onDone }: PinFormProps) {
  return (
    <Form
      action="Crear mi PIN"
      onSubmit={async (form) => {
        const pin = field(form, 'pin');
        if (pin !== field(form, 'again')) return 'Los dos PIN no son iguales.';
        try {
          const response = await send(path, { pin });
          onDone(phoneTokenSchema.parse(await response.json()).token);
          return undefined;
        } catch (problem) {
          return explainError(problem);
        }
      }}
    >
      <PinInput name="pin" label="PIN nuevo" isNew />
      <PinInput name="again" label="Repetilo" isNew />
    </Form>
  );
}

function NewPin({ onDone, onUsed }: { onDone: (token: string) => void; onUsed: () => void }) {
  const { data, error, status, reload } = useData(invitedSchema, '/worker-access');
  const used = status === 401;
  useEffect(() => {
    if (used) onUsed();
  }, [used, onUsed]);

  if (error) return used ? null : <Failed error={error} onRetry={reload} />;
  if (!data) return null;
  return (
    <Entry worker>
      <h1>Hola, {firstName(data.name)}</h1>
      <p>
        Creá un PIN de 4 números para entrar a tu perfil de {data.plant}. Si ya tenías uno, este lo
        cambia.
      </p>
      <PinForm path="/worker-access/pin" onDone={onDone} />
      <p className="muted">
        No le digás tu PIN a nadie. ¿No sos {data.name}? Avisale a tu administrador.
      </p>
      <BackToRecord />
    </Entry>
  );
}

interface SignInProps {
  note: string;
  onDone: (token: string) => void;
  onAsked: () => void;
}

/** One thing at a time: the cédula, and then the PIN. The phone keeps the first one. */
function SignIn({ note, onDone, onAsked }: SignInProps) {
  const [idNumber, setIdNumber] = useState(knownIdNumber);
  const [isNew, setIsNew] = useState(false);

  if (!idNumber) {
    return (
      <Entry worker>
        <h1>Entrá a tu perfil</h1>
        {note && <p role="status">{note}</p>}
        <Form
          action="Seguir"
          onSubmit={(form) => {
            setIdNumber(idNumberSchema.parse(field(form, 'idNumber')));
            return Promise.resolve(undefined);
          }}
        >
          <IdNumberInput />
        </Form>
        <BackToRecord />
      </Entry>
    );
  }

  const who = (
    <p className="row">
      <span className="grow">Cédula {writtenIdNumber(idNumber)}</span>
      <button
        type="button"
        className="link"
        onClick={() => {
          forgetIdNumber();
          setIsNew(false);
          setIdNumber('');
        }}
      >
        Cambiar
      </button>
    </p>
  );
  if (isNew) {
    return (
      <Entry worker>
        <h1>Pedí tu acceso</h1>
        {who}
        <Form
          key="join"
          action="Pedir mi acceso"
          onSubmit={async (form) => {
            try {
              const response = await send('/profile/join', { idNumber, name: field(form, 'name') });
              keepJoin(phoneTokenSchema.parse(await response.json()).token);
              keepIdNumber(idNumber);
              onAsked();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            Tu nombre completo
            <input name="name" autoComplete="name" minLength={3} maxLength={120} required />
          </label>
        </Form>
        <p className="muted">
          Tu nombre y tu cédula le llegan a quien administra tu planta, que aprueba tu acceso.
        </p>
        <button
          className="link"
          onClick={() => {
            setIsNew(false);
          }}
        >
          Ya tengo PIN
        </button>
      </Entry>
    );
  }
  return (
    <Entry worker>
      <h1>Poné tu PIN</h1>
      {note && <p role="status">{note}</p>}
      {who}
      <Form
        key="pin"
        action="Entrar"
        onSubmit={async (form) => {
          try {
            const response = await send('/profile/sign-in', { idNumber, pin: field(form, 'pin') });
            keepIdNumber(idNumber);
            onDone(phoneTokenSchema.parse(await response.json()).token);
            return undefined;
          } catch (problem) {
            return problem instanceof ApiError && problem.status === 401
              ? 'La cédula o el PIN no coinciden. Después de 5 intentos hay que pedir acceso otra vez.'
              : explainError(problem);
          }
        }}
      >
        <PinInput name="pin" label="PIN" />
      </Form>
      <button
        className="pill gray"
        onClick={() => {
          setIsNew(true);
        }}
      >
        No tengo PIN o se me olvidó
      </button>
      <BackToRecord />
    </Entry>
  );
}

/** How often the phone asks if it was already approved. */
const EVERY = 5000;

interface JoiningProps {
  onDone: (token: string) => void;
  onEnd: (why: string) => void;
}

/** From asking to choosing the PIN, always on the same phone. */
function Joining({ onDone, onEnd }: JoiningProps) {
  const { data, error, status, reload } = useData(joinSchema, '/profile/join');
  const old = status === 401;
  useEffect(() => {
    if (old) onEnd('Ese pedido ya venció. Si no tenés PIN, hacelo otra vez.');
  }, [old, onEnd]);
  const waiting = data?.state === 'waiting';
  useRepeated(reload, waiting ? EVERY : undefined);

  if (error) return old ? null : <Failed error={error} onRetry={reload} />;
  if (!data) return null;
  if (data.state === 'approved') {
    return (
      <Entry worker>
        <h1>¡Listo, {firstName(data.name)}!</h1>
        <p>Ya te aprobaron en {data.plant}. Creá un PIN de 4 números para entrar a tu perfil.</p>
        <PinForm path="/profile/join/pin" onDone={onDone} />
        <p className="muted">No le digás tu PIN a nadie.</p>
      </Entry>
    );
  }
  return (
    <Entry worker>
      {waiting ? (
        <>
          <h1>Mostrá este código</h1>
          <p className="join-code">{data.code}</p>
          <p>
            Enseñáselo a tu administrador de {data.plant}. Cuando te apruebe, aquí mismo vas a crear
            tu PIN.
          </p>
          <p className="muted">Podés cerrar esta página y volver después desde este celular.</p>
        </>
      ) : (
        <>
          <h1>No se aprobó</h1>
          <p>Hablá con tu administrador de {data.plant}.</p>
        </>
      )}
      <button
        className="link"
        onClick={() => {
          onEnd('');
        }}
      >
        {waiting ? 'Entrar con otra cédula o con mi PIN' : 'Volver a empezar'}
      </button>
      <BackToRecord />
    </Entry>
  );
}

/** Its own yes, apart from the terms: saying no changes nothing else. */
function FaceSection(props: { plant: string; allowed: boolean; onChange: () => Promise<void> }) {
  const { plant, allowed, onChange } = props;
  return (
    <section className="part stack">
      <h2>Tu cara en la entrada</h2>
      {allowed ? (
        <p>Aceptaste que la estación compare tu cara con la foto de tu carné.</p>
      ) : (
        <>
          <p>
            Si aceptás, la estación de {plant} compara tu cara con la foto de tu carné para
            confirmar que sos vos. Para compararlas, las dos pueden enviarse a Amazon Web Services,
            en Estados Unidos. La estación borra la imagen al terminar y no la usa para nada más.
          </p>
          <p>Es opcional. Si no aceptás, igual entrás: el guarda confirma que sos vos.</p>
        </>
      )}
      <Form
        action={allowed ? 'Dejar de usar mi cara' : 'Acepto que comparen mi cara'}
        onSubmit={async () => {
          try {
            await send('/profile/face', { allowed: !allowed, version: FACE_VERSION }, 'PUT');
            await onChange();
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <small>Texto provisional: falta la aprobación legal.</small>
      </Form>
    </section>
  );
}

function Failed({ error, onRetry }: { error: string; onRetry: () => Promise<void> }) {
  return (
    <Screen scene="warning">
      <h1>No se pudo abrir</h1>
      <p>{error}</p>
      <button className="pill" onClick={() => void onRetry()}>
        Intentar de nuevo
      </button>
    </Screen>
  );
}

function Own({ onSignOut }: { onSignOut: (why: string) => void }) {
  const { data, error, status, reload } = useData(profileSchema, '/profile');
  const [taking, setTaking] = useState<string>();
  const [updating, setUpdating] = useState(false);
  const [asking, setAsking] = useState(false);
  /** The photo is offered only the first time. After that, it is changed with the other data. */
  const [first, setFirst] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [updating, asking]);
  const ended = status === 401;
  useEffect(() => {
    if (ended) onSignOut('Entrá otra vez a tu perfil.');
  }, [ended, onSignOut]);

  if (error) return ended ? null : <Failed error={error} onRetry={reload} />;
  if (!data) return null;
  const { plant, name, own } = data;

  if (!own) {
    return (
      <Page title="Antes de empezar" text="Leé qué guarda tu planta y para qué.">
        <Terms plant={plant} />
        <Form
          action="Entrar a mi perfil"
          onSubmit={async () => {
            try {
              await send('/profile/terms', { version: TERMS_VERSION });
              setFirst(true);
              await reload();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label className="accept">
            <input type="checkbox" required />
            <span>Leí y acepto los términos y condiciones.</span>
          </label>
        </Form>
      </Page>
    );
  }

  const kinds = sizeKindsOf(own.equipment);
  const unknown = kinds.filter((kind) => !own.sizes[kind]);

  const saveEmergency = async (form: FormData) => {
    const emergency = emergencyOf(form);
    if (typeof emergency === 'string') return emergency;
    try {
      await send('/profile/emergency', emergency, 'PUT');
      await reload();
      setUpdating(false);
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  };
  if (!own.emergency) {
    return (
      <Page
        title="¿A quién llamamos si te pasa algo?"
        text="Lo ve solo tu administrador, y lo podés cambiar después."
      >
        <Form action="Guardar" onSubmit={saveEmergency}>
          <EmergencyInputs emergency={null} required />
        </Form>
      </Page>
    );
  }

  if (first && own.photo === 'none') {
    return (
      <Page title="Agregá tu foto" text="Sale en tu carné, para que el guarda te reconozca.">
        <PhotoSection photo={own.photo} onChange={reload} />
        <button
          className="link"
          onClick={() => {
            setFirst(false);
          }}
        >
          Ahora no
        </button>
      </Page>
    );
  }
  if (updating) {
    return (
      <Page
        title="Actualizar mis datos"
        text="Tu foto, tus tallas y a quién llamar en una emergencia."
      >
        <PhotoSection photo={own.photo} onChange={reload} />
        <SizesSection
          kinds={kinds}
          sizes={own.sizes}
          onSaved={async () => {
            await reload();
            setUpdating(false);
          }}
        />
        <section className="part stack">
          <Form action="Guardar el contacto" onSubmit={saveEmergency}>
            <EmergencyInputs emergency={own.emergency} required />
          </Form>
        </section>
        <button
          className="pill gray"
          onClick={() => {
            setUpdating(false);
          }}
        >
          Volver a mi perfil
        </button>
      </Page>
    );
  }

  if (asking) {
    return (
      <Page title="Tus derechos" text="Podés pedir ver, corregir o borrar lo que se guarda de vos.">
        <OwnRequests plant={plant} />
        <button
          className="pill gray"
          onClick={() => {
            setAsking(false);
          }}
        >
          Volver a mi perfil
        </button>
      </Page>
    );
  }

  const { today, course, courses, expiresOn } = own;
  const wanted = courses.find((one) => one.id === taking);
  const material = taking === 'induction' ? course : wanted?.material;
  if (material) {
    return (
      <Course
        course={material}
        name={wanted?.name ?? 'Tu inducción'}
        onDeliver={async (exam) => {
          const { versionId } = material;
          const response = await send('/profile/exams', { ...exam, versionId });
          return examResultSchema.parse(await response.json());
        }}
        onClose={() => {
          setTaking(undefined);
          void reload();
        }}
      />
    );
  }

  return (
    <Page title={`Hola, ${firstName(name)}`} text="Este es tu carné.">
      <article className="pass" aria-label="Tu carné">
        <header>
          <Mark />
          <b>{plant}</b>
        </header>
        <div className="row">
          <OwnPhoto name={name} photoId={own.photoId} />
          <span className="grow">
            <h2>{name}</h2>
            <small>
              {own.position}
              {own.kind === 'contractor' && ', contratista'}
            </small>
          </span>
        </div>
        <QrCode code={own.badgeCode} />
        <p>Mostrale este código al guarda.</p>
      </article>

      <section className="part stack">
        <h2>Tus cursos</h2>
        <div className="row">
          <ExpirationSign expiresOn={expiresOn} today={today} size={40} missing="Sin hacer" />
          <span className="grow">
            <b>Inducción</b>
            <ExpirationText expiresOn={expiresOn} today={today} missing="Sin hacer" />
          </span>
        </div>
        {expiration(expiresOn, today) !== 'good' &&
          (course ? (
            <button
              className="pill main"
              onClick={() => {
                setTaking('induction');
              }}
            >
              Hacer la inducción
            </button>
          ) : (
            <p>{plant} todavía no la ha publicado. Avisale a tu administrador.</p>
          ))}
        {courses.map((one) => (
          <div className="stack" key={one.id}>
            <div className="row">
              <CourseSign course={one} today={today} size={40} />
              <span className="grow">
                <b>{one.name}</b>
                <CourseText course={one} today={today} />
                {!one.required && <small>No lo necesitás para entrar</small>}
              </span>
            </div>
            {expiration(one.expiresOn, today) !== 'good' && (
              <button
                className={`pill ${one.required ? 'main' : 'gray'}`}
                aria-label={`Hacer el curso: ${one.name}`}
                onClick={() => {
                  setTaking(one.id);
                }}
              >
                Hacer el curso
              </button>
            )}
          </div>
        ))}
      </section>

      <OwnEquipment equipment={own.equipment} today={today} onChange={reload} />

      <section className="part stack">
        <h2>Tus datos</h2>
        {own.photo === 'refused' && (
          <p className="bad">La foto que mandaste no sirvió. Mandá otra.</p>
        )}
        {unknown.length > 0 && (
          <p>Falta tu talla de {listedSizes(unknown)}. Con ella te piden el equipo que te queda.</p>
        )}
        <button
          className={`pill ${unknown.length > 0 ? 'main' : 'gray'}`}
          onClick={() => {
            setUpdating(true);
          }}
        >
          Actualizar mis datos
        </button>
        <button
          className="link"
          onClick={() => {
            setAsking(true);
          }}
        >
          Pedir una copia, corregirlos o borrarlos
        </button>
      </section>

      {own.face !== null && <FaceSection plant={plant} allowed={own.face} onChange={reload} />}

      <section className="part">
        <button
          className="link"
          onClick={() => {
            forgetIdNumber();
            send('/profile', undefined, 'DELETE').then(
              () => {
                onSignOut('');
              },
              () => {
                onSignOut('');
              },
            );
          }}
        >
          Salir de mi perfil en este celular
        </button>
      </section>
    </Page>
  );
}

interface SizesProps {
  kinds: SizeKind[];
  sizes: Sizes;
  onSaved: () => Promise<void>;
}

/** Only of what their position needs. */
function SizesSection({ kinds, sizes, onSaved }: SizesProps) {
  if (kinds.length === 0) return null;
  return (
    <section className="part stack">
      <Form
        action="Guardar mis tallas"
        onSubmit={async (form) => {
          try {
            await send('/profile/sizes', sizesOf(form, kinds), 'PUT');
            await onSaved();
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <SizeInputs
          kinds={kinds}
          sizes={sizes}
          hint="Con ellas te piden el equipo que te queda."
          required
        />
      </Form>
    </section>
  );
}

/** An image cannot carry the token of the phone, so it is brought first. */
function OwnPhoto({ name, photoId }: { name: string; photoId: string | null }) {
  const [source, setSource] = useState('');
  useEffect(() => {
    if (!photoId) return undefined;
    let address = '';
    let closed = false;
    fetchPhoto().then(
      (blob) => {
        if (closed) return;
        address = URL.createObjectURL(blob);
        setSource(address);
      },
      // The initials stay.
      () => undefined,
    );
    return () => {
      closed = true;
      URL.revokeObjectURL(address);
    };
  }, [photoId]);
  const style = { width: 96, height: 96, fontSize: 36 };
  return photoId && source ? (
    <img className="photo" style={style} src={source} alt="Tu foto" />
  ) : (
    <span className="photo" style={style} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

const fetchPhoto = async () => (await send('/profile/photo', undefined, 'GET')).blob();

type Photo = NonNullable<Data['own']>['photo'];

const photoText: Record<Photo, string> = {
  none: 'Todavía no tenés. Tomala de frente, con buena luz, sin casco ni lentes oscuros.',
  waiting: 'Ya la mandaste. Falta que tu administrador la apruebe.',
  refused: 'La última no sirvió. Tomala de frente, con buena luz, sin casco ni lentes oscuros.',
  approved: 'Es la que ve el guarda. Si mandás otra, primero la aprueba tu administrador.',
};

function PhotoSection({ photo, onChange }: { photo: Photo; onChange: () => Promise<void> }) {
  const [message, setMessage] = useState('');

  async function change(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('Mandando la foto…');
    try {
      const small = await shrinkPhoto(file).catch(() => undefined);
      if (!small) {
        setMessage('No se pudo abrir esa foto. Probá con otra.');
        return;
      }
      await send('/profile/photo', small, 'PUT');
      setMessage('');
      await onChange();
    } catch (problem) {
      setMessage(explainError(problem));
    }
  }

  return (
    <section className="part stack">
      <h2>Tu foto</h2>
      <p>{photoText[photo]}</p>
      <label className="pill gray upload">
        {photo === 'none' ? 'Agregar mi foto' : 'Mandar otra foto'}
        <input type="file" accept="image/*" onChange={(event) => void change(event)} />
      </label>
      <p role="status">{message}</p>
    </section>
  );
}
