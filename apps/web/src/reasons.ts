import type { EntryReason } from '@casco/schema';
import { problemText } from './standing.js';

/** Why someone did not pass, for the guard and for the manager. */
const texts: Record<EntryReason['code'], string> = {
  ...problemText,
  no_permit: 'No tiene autorización para entrar.',
  induction_missing: 'Le falta la inducción.',
  induction_expired: 'Se le venció la inducción.',
  no_equipment_chosen: 'Su puesto no tiene equipo elegido.',
  equipment_missing: 'Le falta',
  equipment_expired: 'Se le venció',
  unknown_badge: 'Este carné no está en la lista.',
  other_person: 'No es la persona del carné.',
  not_confirmed: 'El encargado no lo confirmó.',
};

export const reasonText = ({ code, name }: EntryReason) =>
  name ? `${texts[code]}: ${name.toLowerCase()}.` : texts[code];
