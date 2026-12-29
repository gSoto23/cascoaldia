import { dayOf } from '@radarepp/rules';

/** The day in Costa Rica, wherever the browser is. */
export const today = () => dayOf(new Date());

const day = (value: string) => Date.parse(`${value}T00:00:00Z`);

export const daysUntil = (value: string, today: string) => (day(value) - day(today)) / 86_400_000;

/** `29 dic 2026` */
export const written = (value: string) =>
  new Intl.DateTimeFormat('es-CR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(day(value));
