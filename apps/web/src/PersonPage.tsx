import {
  catalogSchema,
  coursesSchema,
  type Delivery,
  permitsSchema,
  personDetailSchema,
  type Picture,
  problemText,
  sizeKindsOf,
  sizeNames,
  writtenIdNumber,
  writtenPhone,
  expiration,
  isMissing,
  needsInduction,
  overall,
  stoppingCourses,
} from '@radarepp/schema';
import { type ChangeEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { QrCode } from './Badge.js';
import { Confirm } from './Confirm.js';
import { stoppedBy } from './standing.js';
import { whenExpires, written } from './dates.js';
import { Download } from './Download.js';
import { ExpirationSign, ExpirationText, withNames } from './expiration.js';
import { field, Form } from './Form.js';
import { LearnHere, PersonCourses } from './PersonCourses.js';
import { Photo, shrinkPhoto } from './Photo.js';
import { ShareLink } from './ShareLink.js';
import { Back, Shell, Waiting } from './Shell.js';
import { Sign, type SignProps } from './signs.js';
import { type Outfit, Worker } from './Worker.js';
import { TrainingPermission } from './TrainingPermission.js';
import { base } from './base.js';

/** The order of the labels next to the drawing. */
const fromTheTop: Picture[] = ['helmet', 'glasses', 'earplugs', 'vest', 'gloves', 'shoes', 'other'];

const listed = (items: { name: string }[]) =>
  new Intl.ListFormat('es').format(items.map((item) => item.name.toLowerCase()));

export function PersonPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useData(personDetailSchema, `/people/${id}`);
  const { data: catalog } = useData(catalogSchema, '/catalog');
  const { data: allPermits, error: permitsError } = useData(permitsSchema, '/permits');
  const { data: courses, error: coursesError } = useData(coursesSchema, '/courses');
  const [message, setMessage] = useState('');
  const [asking, setAsking] = useState<'badge' | 'leave'>();

  if (!data || !catalog || !allPermits || !courses) {
    return (
      <Shell>
        <Back to="/personal" />
        <Waiting error={error ?? permitsError ?? coursesError} onRetry={reload} />
      </Shell>
    );
  }

  const { person, today, deliveries } = data;
  const state = overall(person, today);
  const contractor = person.kind === 'contractor';
  const proposed = `/people/${id}/photos/${person.proposedPhotoId ?? ''}`;
  const missing = contractor ? 'Sin revisar' : 'Sin entregar';
  const permits = allPermits.permits.filter((permit) => permit.personId === id);
  const stopped = stoppedBy(person, permits);

  const kinds = contractor
    ? []
    : sizeKindsOf(
        catalog.equipment.filter((item) => person.equipment.some(({ id }) => id === item.id)),
      );
  const items = withNames(person, catalog).sort(
    (a, b) => fromTheTop.indexOf(a.picture) - fromTheTop.indexOf(b.picture),
  );
  const lacking = items.filter((item) => isMissing(item, today));
  const outfit: Outfit = {};
  for (const item of items) {
    // Two things can share a drawing. If one is missing, it shows.
    if (outfit[item.picture] !== 'missing') {
      outfit[item.picture] = lacking.includes(item) ? 'missing' : 'worn';
    }
  }
  const pending = [
    ...(needsInduction(person, today) ? [{ name: 'Inducción' }] : []),
    ...stoppingCourses(person, today),
    ...lacking,
  ];
  const soon = [
    { name: 'Inducción', expiresOn: person.inductionExpiresOn },
    ...person.courses,
    ...items,
  ].filter((item) => expiration(item.expiresOn, today) === 'soon');
  const verdict = readVerdict();

  // The main button does what is pending. Equipment goes first: it is what gets handed over.
  const equipmentFirst = state === 'missing' || state === 'soon';
  const learning = equipmentFirst ? undefined : whatToLearn();

  function whatToLearn(): string | undefined {
    if (expiration(person.inductionExpiresOn, today) !== 'good') return 'Hacer la inducción';
    const course = stoppingCourses(person, today).length > 0;
    return course || soon.length > 0 ? 'Hacer el curso' : undefined;
  }

  function readVerdict(): { text: string; sign: Pick<SignProps, 'tone' | 'show'> } {
    if (stopped) return { text: stopped, sign: { tone: 'stop', show: 'cross' } };
    if (pending.length > 0) {
      return { text: `Le falta: ${listed(pending)}`, sign: { tone: 'stop', show: 'cross' } };
    }
    if (state === 'unknown') {
      return {
        text: 'Su puesto no tiene equipo elegido',
        sign: { tone: 'warn', show: 'exclamation' },
      };
    }
    if (soon.length > 0) {
      const days = soon.map(({ name, expiresOn }) => ({
        name: `${name} ${whenExpires(expiresOn ?? today, today)}`,
      }));
      return {
        text: `Se le vence: ${listed(days)}`,
        sign: { tone: 'warn', show: 'exclamation' },
      };
    }
    return { text: 'Al día', sign: { tone: 'go', show: 'check' } };
  }

  /** Runs it, shows what went wrong, and brings the fresh data. */
  async function run(work: () => Promise<unknown>) {
    setMessage('');
    try {
      await work();
      await reload();
    } catch (problem) {
      setMessage(explainError(problem));
    }
  }

  function changePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('Guardando la foto…');
    shrinkPhoto(file).then(
      (photo) => run(() => send(`/people/${id}/photo`, photo, 'PUT')),
      () => {
        setMessage('No se pudo abrir esa foto. Probá con otra.');
      },
    );
  }

  return (
    <Shell wide>
      <header className="row heading">
        <Back to="/personal" />
        {person.photoId && <Photo person={person} size={56} eager />}
        <span className="grow">
          <h1 className="name">{person.name}</h1>
          <p className="muted">
            {contractor ? `${person.position.name}, contratista` : person.position.name}
            {person.idNumber && (
              <>
                , <span className="unbroken">cédula {writtenIdNumber(person.idNumber)}</span>
              </>
            )}
          </p>
        </span>
        <Link className="pill gray small" to={`/personal/${id}/editar`}>
          Editar los datos
        </Link>
      </header>
      <div className="person">
        <section className="stack answer">
          <div className="row verdict">
            <Sign {...verdict.sign} size={52} />
            <h2>{verdict.text}</h2>
          </div>
          {stopped && pending.length > 0 && <p>También le falta: {listed(pending)}.</p>}
          {learning && (
            <LearnHere personId={id} className="pill main">
              {learning}
            </LearnHere>
          )}
          {state === 'unknown' ? (
            <Link
              className={`pill ${learning ? 'gray' : 'main'}`}
              to={`/ajustes/puestos/${person.position.id}`}
            >
              Elegir el equipo de su puesto
            </Link>
          ) : (
            <Link
              className={`pill ${equipmentFirst ? 'main' : 'gray'}`}
              to={contractor ? `/personal/${id}/revisar` : `/entregar/${id}`}
            >
              {contractor ? 'Revisar su equipo' : 'Entregar equipo'}
            </Link>
          )}
        </section>
        <div className="stage">
          <Worker outfit={outfit} />
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <ExpirationSign
                  expiresOn={item.expiresOn}
                  today={today}
                  size={34}
                  missing={missing}
                />
                <span>
                  <b>{item.name}</b>
                  <ExpirationText expiresOn={item.expiresOn} today={today} missing={missing} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="columns">
        {contractor && (
          <section className="part stack">
            <h2>Autorización</h2>
            {permits.map((permit) => (
              <div key={permit.contractor.id}>
                <Link className="link" to={`/contratistas/${permit.contractor.id}`}>
                  {permit.contractor.name}
                </Link>
                <small>
                  Hasta el {written(permit.endsOn)}. {permit.areas}
                </small>
                {permit.problems.map((problem) => (
                  <small key={problem} className="bad">
                    {problemText[problem]}
                  </small>
                ))}
              </div>
            ))}
            {permits.length === 0 && <p>Ningún contratista tiene a esta persona.</p>}
          </section>
        )}

        <div>
          <PersonCourses detail={data} courses={courses.extra} onChange={reload} />

          {kinds.length > 0 && (
            <section className="part stack" aria-label="Tallas">
              <h2>Tallas</h2>
              <dl className="own-sizes">
                {kinds.map((kind) => (
                  <div key={kind}>
                    <dt className="capital">{sizeNames[kind]}</dt>
                    <dd className={person.sizes[kind] ? '' : 'bad'}>
                      {person.sizes[kind] ?? 'Falta'}
                    </dd>
                  </div>
                ))}
              </dl>
              {kinds.some((kind) => !person.sizes[kind]) && (
                <Link className="link" to={`/personal/${id}/editar`}>
                  Completar las tallas
                </Link>
              )}
            </section>
          )}

          <section className="part stack" aria-label="Contacto de emergencia">
            <h2>Contacto de emergencia</h2>
            {person.emergency ? (
              <p>
                {person.emergency.name}
                <a className="link" href={`tel:${person.emergency.phone}`}>
                  {writtenPhone(person.emergency.phone)}
                </a>
              </p>
            ) : (
              <>
                <p className="bad">Falta. Se le pide al entrar a su perfil.</p>
                <Link className="link" to={`/personal/${id}/editar`}>
                  Agregarlo
                </Link>
              </>
            )}
          </section>
        </div>

        <section className="part stack" aria-label="Su perfil">
          <h2>Su perfil</h2>
          <p>
            {data.hasPin
              ? 'Ya creó su PIN. Si lo olvida, crea otro con su cédula.'
              : 'Todavía no ha creado su PIN.'}
          </p>
          <ShareLink
            path={`/people/${id}/induction-link`}
            page="/perfil"
            label={`Mandáselo solo a ${person.name}`}
            expiresOn={data.inductionLinkExpiresOn}
            onChange={reload}
          >
            En su celular ve su carné, hace sus cursos y manda su foto.
          </ShareLink>
          <TrainingPermission personId={id} />
        </section>

        <section className="part stack">
          <h2>Foto y carné</h2>
          <div className="row">
            <Photo person={person} size={104} full eager />
            <span className="grow stack">
              <label className="pill gray small upload">
                {person.photoId ? 'Cambiar la foto' : 'Agregar la foto'}
                <input type="file" accept="image/*" onChange={changePhoto} />
              </label>
              {!person.photoId && (
                <small>De frente, con buena luz, sin casco ni lentes oscuros.</small>
              )}
              <p role="status">{message}</p>
            </span>
          </div>
          {person.proposedPhotoId && (
            <div className="row proposed">
              <img
                className="photo"
                src={`${base}/api/people/${id}/photos/${person.proposedPhotoId}`}
                alt={`La foto que mandó ${person.name}`}
              />
              <span className="grow stack">
                <b>Mandó esta foto</b>
                <small>Confirmá que es esa persona y que se le ve bien la cara.</small>
                <button
                  className="pill main small"
                  onClick={() => void run(() => send(`${proposed}/approval`, {}))}
                >
                  Usar esta foto
                </button>
                <button
                  className="link"
                  onClick={() => void run(() => send(proposed, undefined, 'DELETE'))}
                >
                  No sirve
                </button>
              </span>
            </div>
          )}
          <div className="row">
            <QrCode code={person.badgeCode} />
            <span className="grow">
              <Link className="link" to={`/personal/${id}/carne`}>
                Ver o imprimir
              </Link>
              <button
                className="link"
                onClick={() => {
                  setAsking('badge');
                }}
              >
                Se perdió: hacer otro
              </button>
            </span>
          </div>
          {asking === 'badge' && (
            <Confirm
              question="El carné anterior deja de servir y hay que imprimir el nuevo."
              action="Hacer otro carné"
              onCancel={() => {
                setAsking(undefined);
              }}
              onConfirm={async () => {
                setAsking(undefined);
                await run(() => send(`/people/${id}/badge`, {}));
              }}
            />
          )}
        </section>
      </div>

      {deliveries.length > 0 && (
        <section className="part stack">
          <h2>{contractor ? 'Equipo revisado' : 'Entregas firmadas'}</h2>
          {deliveries.map((delivery) => (
            <SignedDelivery
              key={delivery.id}
              delivery={delivery}
              name={person.name}
              onChange={reload}
            />
          ))}
        </section>
      )}

      <section className="part row closing">
        <div className="grow">
          <h2>Historial</h2>
          <p>
            {contractor
              ? 'Inducciones, cursos, equipo revisado, autorizaciones e ingresos.'
              : 'Inducciones, cursos, entregas con su firma e ingresos.'}
          </p>
        </div>
        <Download path={`people/${id}`} label={`Historial de ${person.name}`} />
      </section>

      <section className="part row closing">
        <div className="grow">
          <h2>Sus datos personales</h2>
          <p>Si pide una copia, corregirlos o borrarlos, hay 5 días hábiles para responder.</p>
        </div>
        <Link className="pill gray small" to="/solicitudes/nueva" state={{ id, name: person.name }}>
          Registrar su solicitud
        </Link>
      </section>

      <div className="part">
        <button
          className="link"
          onClick={() => {
            setAsking('leave');
          }}
        >
          {contractor ? 'Ya no viene' : 'Ya no trabaja aquí'}
        </button>
      </div>
      {asking === 'leave' && (
        <Confirm
          question={`${person.name} sale de la lista, el carné deja de servir y la foto se borra. Su historial se conserva.`}
          action="Sacar de la lista"
          onCancel={() => {
            setAsking(undefined);
          }}
          onConfirm={async () => {
            try {
              await send(`/people/${id}/leave`, {});
              await navigate('/personal');
            } catch (problem) {
              setAsking(undefined);
              setMessage(explainError(problem));
            }
          }}
        />
      )}
    </Shell>
  );
}

interface SignedProps {
  delivery: Delivery;
  name: string;
  onChange: () => Promise<void>;
}

function SignedDelivery({ delivery, name, onChange }: SignedProps) {
  const [correcting, setCorrecting] = useState(false);
  const { id, correction } = delivery;

  return (
    <article className="delivery">
      <div className="row">
        <span className={`grow ${correction ? 'struck' : ''}`}>
          <b>{delivery.items.map((item) => item.name).join(', ')}</b>
          <small>
            {written(delivery.deliveredOn)}, {delivery.kind === 'checked' ? 'revisó' : 'entregó'}{' '}
            {delivery.deliveredBy}
          </small>
        </span>
        {delivery.kind === 'delivered' && (
          <img
            src={`${base}/api/deliveries/${id}/signature`}
            alt={`Firma de ${name}`}
            loading="lazy"
          />
        )}
      </div>
      {correction ? (
        <small className="bad">
          No cuenta: {correction.reason} ({correction.correctedBy})
        </small>
      ) : correcting ? (
        <Form
          action="Guardar la corrección"
          onSubmit={async (data) => {
            try {
              await send(`/deliveries/${id}/correction`, { reason: field(data, 'reason') });
              await onChange();
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <label>
            ¿Qué pasó? Se conserva, pero deja de contar.
            <input name="reason" minLength={3} maxLength={300} required autoFocus />
          </label>
        </Form>
      ) : (
        <button
          className="link"
          onClick={() => {
            setCorrecting(true);
          }}
        >
          Fue un error
        </button>
      )}
    </article>
  );
}
