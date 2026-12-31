import type { ChemicalSymbol } from '@radarepp/schema';
import type { ReactNode } from 'react';
import {
  Mark,
  orange,
  orangeShade,
  Pose,
  poses,
  silver,
  silverShade,
  Situated,
  skin,
  skinShade,
  warehouse,
  Words,
} from './kit.js';

const line = { fill: 'none', stroke: '#111', strokeWidth: 6, strokeLinecap: 'round' } as const;

/** Inside the diamond, around 0,0. */
const symbols: Record<ChemicalSymbol, ReactNode> = {
  flame: (
    <>
      <path d="M2-30q2 14 12 22t10 20q0 18-24 18t-24-18q0-12 10-20 2 8 8 9Q-10-14 2-30z" />
      <path d="M-24 36h48" {...line} />
    </>
  ),
  corrosion: (
    <>
      <path d="M-46-22l28-13 5 10-28 13zM46-22l-28-13-5 10 28 13z" />
      <path d="M-17-16v14M17-16v14" stroke="#111" strokeWidth="6" strokeDasharray="5 4" />
      <path d="M-46 6h20q8 14 18 0h4v14h-42z" />
      <path d="M4 10q8-6 14 2 10 8 26 2v10q-16 6-30 0-10-2-10-14z" />
      <path d="M-30 32h60" {...line} strokeWidth="5" />
    </>
  ),
  skull: (
    <>
      <path d="M0-32q24 0 24 22 0 10-8 14v10h-32V4q-8-4-8-14 0-22 24-22z" />
      <path d="M-30 18l60 18M30 18l-60 18" {...line} />
      <path d="M-14-12h10v10h-10zM4-12h10v10H4z" fill="#fff" />
    </>
  ),
  health: (
    <>
      <circle cy="-26" r="10" />
      <path d="M-22 36v-34q0-14 14-14h16q14 0 14 14v34z" />
      <path d="M0-6l5 12 13-3-8 11 8 11-13-3-5 12-5-12-13 3 8-11-8-11 13 3z" fill="#fff" />
    </>
  ),
};

interface ChemicalSignProps {
  symbol: ChemicalSymbol;
  size: number;
  x?: number;
  y?: number;
}

/** Red diamond of the international labels, with drawings of our own. */
export function ChemicalSign({ symbol, size, x, y }: ChemicalSignProps) {
  return (
    <svg x={x} y={y} viewBox="-60 -60 120 120" width={size} height={size} aria-hidden="true">
      <path d="M0-54L54 0 0 54-54 0z" fill="#fff" stroke="#e5301f" strokeWidth="8" />
      <g transform="scale(.8)" fill="#111">
        {symbols[symbol]}
      </g>
    </svg>
  );
}

const table = (
  <path d="M-900 196h2200v14h-2200zM40 210h14v36H40zM346 210h14v36h-14z" fill={silverShade} />
);

export const chemicals = {
  'chem-bottle': (
    <Situated>
      {warehouse}
      {table}
      <path d="M182 74h36v18q0 10 14 24v80h-64v-80q14-14 14-24z" fill="#cdeef8" opacity=".85" />
      <path d="M168 138h64v58h-64z" fill="#8fd3e8" />
      <path d="M180 60h40v16h-40z" fill="var(--red)" />
      <path d="M168 128h64v36h-64z" fill="#fff" stroke={silverShade} strokeDasharray="5 5" />
      <text x="200" y="154" fill="var(--ink)" fontSize="24" textAnchor="middle">
        ?
      </text>
      <Words x={200} y={36}>
        ¿Agua?
      </Words>
    </Situated>
  ),
  'chem-label': (
    <Situated>
      {warehouse}
      <rect x="66" y="16" width="268" height="238" rx="12" fill="#fff" />
      <path d="M66 28q0-12 12-12h244q12 0 12 12v32H66z" fill="var(--blue)" />
      <text x="82" y="46" fill="#fff" fontSize="20">
        Limpiador X-20
      </text>
      <ChemicalSign symbol="corrosion" x={78} y={72} size={82} />
      <text x="248" y="122" fill="var(--red)" fontSize="28" textAnchor="middle">
        PELIGRO
      </text>
      <text x="82" y="182" fill="var(--ink)" fontSize="15">
        Quema la piel y los ojos.
      </text>
      <text x="82" y="204" fill="var(--ink)" fontSize="15">
        Usá guantes y gafas cerradas.
      </text>
      <text x="82" y="240" fill="var(--ink)" fontSize="15">
        Emergencias: 800-INTOXICA
      </text>
    </Situated>
  ),
  'chem-symbols': (
    <Situated>
      {warehouse}
      <ChemicalSign symbol="flame" x={20} y={60} size={120} />
      <ChemicalSign symbol="corrosion" x={140} y={100} size={120} />
      <ChemicalSign symbol="skull" x={260} y={60} size={120} />
    </Situated>
  ),
  'chem-mix': (
    <Situated>
      {warehouse}
      <path d="M150 170h100l-12 75h-76z" fill={silverShade} />
      <path d="M150 170h100l-3 18h-94z" fill="#8fd3e8" />
      <g transform="rotate(38 96 110)">
        <path d="M70 78h52v74H70zM86 62h20v16H86z" fill="#fff" />
        <text x="96" y="122" fill="var(--ink)" fontSize="16" textAnchor="middle">
          Cloro
        </text>
      </g>
      <g transform="rotate(-38 304 110)">
        <path d="M278 78h52v74h-52zM294 62h20v16h-20z" fill={orange} />
        <text x="304" y="122" fill="var(--ink)" fontSize="16" textAnchor="middle">
          Ácido
        </text>
      </g>
      <path
        d="M176 160q-18-20 0-36t4-34M202 160q-18-20 0-36t4-34M228 160q-18-20 0-36t4-34"
        fill="none"
        stroke="#d6e04a"
        strokeWidth="8"
        strokeLinecap="round"
        opacity=".85"
      />
    </Situated>
  ),
  'chem-eye': (
    <Situated>
      {warehouse}
      <path d="M210 190h120q-6 26-60 26t-60-26z" fill="var(--green)" />
      <path d="M262 214h16v32h-16z" fill={silverShade} />
      <path
        d="M244 190q-6-52-28-58M296 190q6-52-24-66"
        fill="none"
        stroke="#8fd3e8"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M140 60h76q30 4 30 40 0 40-44 44-10 26-40 22-34-6-34-52 0-40 12-54z" fill={skin} />
      <path d="M128 62q34-34 92 0 6 14-8 14-40-10-58 6-8 22-28 20-10-20 2-40z" fill="#2a1c16" />
      <path d="M190 104q14-14 32 0-16 14-32 0z" fill="#fff" />
      <circle cx="208" cy="104" r="7" fill="#1b3b4a" />
      <path d="M158 164l-34 82H56l40-104z" fill="#2e5a78" />
      <path d="M176 104q10 4 14 0" stroke={skinShade} strokeWidth="4" fill="none" />
    </Situated>
  ),
  'chem-spill': (
    <Situated>
      {warehouse}
      <path d="M166 88h92v157h-92z" fill={orange} />
      <path d="M212 88h46v157h-46z" fill={orangeShade} />
      <path d="M160 84h104v12H160zM160 160h104v8H160zM160 236h104v10H160z" fill={silver} />
      <path d="M258 206q14 4 12 38" fill="none" stroke="#c6e04a" strokeWidth="8" />
      <ellipse cx="292" cy="256" rx="82" ry="17" fill="#c6e04a" />
      <Pose x={56} y={245} scale={1.35} {...poses.standing} />
      <Mark tone="stop" x={272} y={176} size={42} />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
