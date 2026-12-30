import {
  type Badges as Printed,
  badgesSchema,
  type Me,
  personDetailSchema,
} from '@radarepp/schema';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { renderSVG } from 'uqr';
import { useData } from './api.js';
import { Mark } from './Logo.js';
import { Pager } from './Pager.js';
import { Photo } from './Photo.js';
import { Back, Shell, Waiting } from './Shell.js';

/** Holds only the random code: nothing about the person. */
export function QrCode({ code, alt = 'Código QR del carné' }: { code: string; alt?: string }) {
  const source = useMemo(() => `data:image/svg+xml,${encodeURIComponent(renderSVG(code))}`, [code]);
  return <img className="qr" src={source} alt={alt} />;
}

function Badge({ person, company }: { person: Printed['people'][number]; company: string }) {
  return (
    <article className="badge">
      <header>
        <Mark />
        <span>{company}</span>
      </header>
      <Photo person={person} size={80} eager />
      <div>
        <b>{person.name}</b>
        <small>{person.position}</small>
        {person.kind === 'contractor' && <small>Contratista</small>}
      </div>
      <QrCode code={person.badgeCode} />
    </article>
  );
}

/** What a printer and a phone can take at once. */
const AT_ONCE = 200;

/** All of them, to print. */
export function Badges({ me }: { me: Me }) {
  const { data, error, reload } = useData(badgesSchema, '/people/badges');
  const [page, setPage] = useState(1);
  const shown = data?.people.slice((page - 1) * AT_ONCE, page * AT_ONCE);
  return (
    <Shell>
      <Back to="/personal" />
      <h1 className="screen-only">Carnés</h1>
      {data && shown ? (
        <>
          <Print count={shown.length} />
          <div className="screen-only">
            <Pager page={page} found={data.people.length} size={AT_ONCE} onChange={setPage} />
          </div>
          <div className="badges">
            {shown.map((person) => (
              <Badge key={person.id} person={person} company={me.company.name} />
            ))}
          </div>
        </>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}

/** One, to show on the phone or to print. */
export function OneBadge({ me }: { me: Me }) {
  const { id = '' } = useParams();
  const { data, error, reload } = useData(personDetailSchema, `/people/${id}`);
  return (
    <Shell>
      <Back to={`/personal/${id}`} />
      <h1 className="screen-only">Carné</h1>
      {data ? (
        <>
          <Print count={1} />
          <div className="badges">
            <Badge
              person={{ ...data.person, position: data.person.position.name }}
              company={me.company.name}
            />
          </div>
        </>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}

function Print({ count }: { count: number }) {
  return (
    <button
      className="pill main screen-only"
      onClick={() => {
        print();
      }}
    >
      {count === 1 ? 'Imprimir' : `Imprimir ${count} carnés`}
    </button>
  );
}
