import { type Me, peopleSchema, type Person } from '@radarepp/schema';
import { useMemo } from 'react';
import { useParams } from 'react-router';
import { renderSVG } from 'uqr';
import { useData } from './api.js';
import { Mark } from './Logo.js';
import { Photo } from './Photo.js';
import { Back, Shell, Waiting } from './Shell.js';

/** Holds only the random code: nothing about the person. */
export function QrCode({ code, alt = 'Código QR del carné' }: { code: string; alt?: string }) {
  const source = useMemo(() => `data:image/svg+xml,${encodeURIComponent(renderSVG(code))}`, [code]);
  return <img className="qr" src={source} alt={alt} />;
}

function Badge({ person, company }: { person: Person; company: string }) {
  return (
    <article className="badge">
      <header>
        <Mark />
        <span>{company}</span>
      </header>
      <Photo person={person} size={80} eager />
      <div>
        <b>{person.name}</b>
        <small>{person.position.name}</small>
        <small>{person.employeeNumber ? `N.º ${person.employeeNumber}` : 'Contratista'}</small>
      </div>
      <QrCode code={person.badgeCode} />
    </article>
  );
}

/** One badge to show on the phone, or all of them to print. */
export function Badges({ me }: { me: Me }) {
  const { id } = useParams();
  const { data, error, reload } = useData(peopleSchema, '/people');
  const people = data?.people.filter((person) => !id || person.id === id);

  return (
    <Shell>
      <Back to={id ? `/personal/${id}` : '/personal'} />
      <h1 className="screen-only">{id ? 'Carné' : 'Carnés'}</h1>
      {people ? (
        <>
          <button
            className="pill main screen-only"
            onClick={() => {
              window.print();
            }}
          >
            {people.length === 1 ? 'Imprimir' : `Imprimir ${people.length} carnés`}
          </button>
          <div className="badges">
            {people.map((person) => (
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
