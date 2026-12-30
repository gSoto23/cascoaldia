import { dayOf } from '@radarepp/rules';

/** The day in Costa Rica, wherever the browser is. */
export const today = () => dayOf(new Date());

const day = (value: string) => Date.parse(`${value}T00:00:00Z`);

export const daysUntil = (value: string, today: string) => (day(value) - day(today)) / 86_400_000;

/** Goes after "vence". */
export function whenExpires(day: string, today: string): string {
  const days = daysUntil(day, today);
  if (days === 0) return 'hoy';
  return days === 1 ? 'mañana' : `en ${days} días`;
}

export const addDays = (value: string, days: number) =>
  new Date(day(value) + days * 86_400_000).toISOString().slice(0, 10);

/** `Martes, 29 de diciembre` */
export const longDay = (value: string) => {
  const text = new Intl.DateTimeFormat('es-CR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(day(value));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** `29 dic 2026` */
export const written = (value: string) =>
  new Intl.DateTimeFormat('es-CR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(day(value));
