import type { Situation } from '@radarepp/schema';
import type { ReactNode } from 'react';
import { chemicals } from './chemicals.js';
import { emergency } from './emergency.js';
import { equipment } from './equipment.js';
import { fire } from './fire.js';
import { forklifts } from './forklifts.js';
import { hazards } from './hazards.js';
import { heat } from './heat.js';
import { induction } from './induction.js';
import { loads } from './loads.js';
import { machines } from './machines.js';

/** The drawings of the library, a file for each course. */
export const situations: Record<Situation, ReactNode> = {
  ...forklifts,
  ...induction,
  ...equipment,
  ...hazards,
  ...emergency,
  ...fire,
  ...loads,
  ...chemicals,
  ...machines,
  ...heat,
};
