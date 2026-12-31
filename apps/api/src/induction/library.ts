import type { LibraryCourse } from '@radarepp/schema';
import { chemicals } from './library/chemicals.js';
import { emergency } from './library/emergency.js';
import { equipment } from './library/equipment.js';
import { fire } from './library/fire.js';
import { forklifts } from './library/forklifts.js';
import { hazards } from './library/hazards.js';
import { heat } from './library/heat.js';
import { induction } from './library/induction.js';
import { loads } from './library/loads.js';
import { machines } from './library/machines.js';

/**
 * The courses of RadarEPP, finished: the manager only chooses who takes them. They stay in the server
 * because they carry the right answers. Nobody endorses them. Sources: docs/capacitaciones.md.
 */
export const library: LibraryCourse[] = [
  induction,
  equipment,
  hazards,
  emergency,
  fire,
  loads,
  chemicals,
  machines,
  forklifts,
  heat,
];
