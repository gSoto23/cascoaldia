import {
  type Catalog,
  daysUntil,
  type Equipment,
  expiration,
  type Person,
  SOON,
} from '@radarepp/schema';
import { written } from './dates.js';
import { Sign } from './signs.js';

interface SignProps extends TextProps {
  size: number;
  /** Of the equipment, when no text next to the sign says it. */
  name?: string;
}

export function ExpirationSign(props: SignProps) {
  const { expiresOn, today, size, missing = 'Sin entregar' } = props;
  const label = (text: string) => (props.name ? `${props.name}: ${text.toLowerCase()}` : text);
  switch (expiration(expiresOn, today)) {
    case 'missing':
      return <Sign tone="stop" show="cross" size={size} label={label(missing)} />;
    case 'expired':
      return <Sign tone="stop" show="cross" size={size} label={label('Vencido')} />;
    case 'soon': {
      const days = daysUntil(expiresOn ?? today, today);
      return <Sign tone="warn" show={days} size={size} label={label(`Vence en ${days} días`)} />;
    }
    case 'good':
      return <Sign tone="go" show="check" size={size} label={label('Al día')} />;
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
