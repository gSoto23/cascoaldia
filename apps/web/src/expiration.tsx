import type { Catalog, Equipment, Person } from '@casco/schema';
import { daysUntil, written } from './dates.js';
import { Sign } from './signs.js';

/** From here on, something is about to expire. */
const SOON = 30;

type Expiration = 'missing' | 'expired' | 'soon' | 'good';

export function expiration(expiresOn: string | null, today: string): Expiration {
  if (!expiresOn) return 'missing';
  const days = daysUntil(expiresOn, today);
  if (days < 0) return 'expired';
  return days <= SOON ? 'soon' : 'good';
}

export const isMissing = (item: Person['equipment'][number], today: string) =>
  ['missing', 'expired'].includes(expiration(item.expiresOn, today));

/** The worst thing about the person's equipment. `unknown` when the position asks for none. */
export function overall(person: Person, today: string): 'unknown' | 'missing' | 'soon' | 'good' {
  if (person.equipment.length === 0) return 'unknown';
  if (person.equipment.some((item) => isMissing(item, today))) return 'missing';
  const soon = person.equipment.some((item) => expiration(item.expiresOn, today) === 'soon');
  return soon ? 'soon' : 'good';
}

export function ExpirationSign(props: TextProps & { size: number }) {
  const { expiresOn, today, size, missing = 'Sin entregar' } = props;
  switch (expiration(expiresOn, today)) {
    case 'missing':
      return <Sign tone="stop" show="cross" size={size} label={missing} />;
    case 'expired':
      return <Sign tone="stop" show="cross" size={size} label="Vencido" />;
    case 'soon': {
      const days = daysUntil(expiresOn ?? today, today);
      return <Sign tone="warn" show={days} size={size} label={`Vence en ${days} días`} />;
    }
    case 'good':
      return <Sign tone="go" show="check" size={size} label="Al día" />;
  }
}

interface TextProps {
  expiresOn: string | null;
  today: string;
  /** What to say when there is no date. */
  missing?: string;
}

export function ExpirationText({ expiresOn, today, missing = 'Sin entregar' }: TextProps) {
  if (!expiresOn) return <small className="bad">{missing}</small>;
  const days = daysUntil(expiresOn, today);
  if (days < 0) return <small className="bad">Venció el {written(expiresOn)}</small>;
  if (days === 0) return <small className="bad">Vence hoy</small>;
  if (days <= SOON) return <small>{days === 1 ? 'Vence mañana' : `Vence en ${days} días`}</small>;
  return <small>Hasta el {written(expiresOn)}</small>;
}

/** The person's equipment with its name and drawing. */
export function withNames(
  person: Person,
  catalog: Catalog,
): (Equipment & { expiresOn: string | null })[] {
  return person.equipment
    .flatMap(({ id, expiresOn }) => {
      const found = catalog.equipment.find((item) => item.id === id);
      return found ? [{ ...found, expiresOn }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
