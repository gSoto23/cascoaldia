import type { ReactNode } from 'react';
import { Mark, Person, Pose, poses, silver, silverShade, Situated } from './kit.js';

const [sky, ground, groundShade] = ['#f3a33c', '#a9703c', '#8a5a2e'];

/** Outdoors at noon. The sun stays clear of the buttons. */
const outdoors = (
  <>
    <path d="M-900-600h2200v1800h-2200z" fill={sky} />
    <circle cx="306" cy="46" r="34" fill="#fff3c4" />
    <circle cx="306" cy="46" r="52" fill="#fff3c4" opacity=".35" />
    <path d="M-900 214q300-34 600-6t500-10 500 8 600-8v900h-2200z" fill={ground} />
    <path d="M-900 262h2200v900h-2200z" fill={groundShade} />
  </>
);

const shade = (x: number) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M8 110v136M142 110v136" stroke={silver} strokeWidth="7" />
    <path d="M-12 116L75 68l87 48z" fill="var(--green)" />
    <path d="M75 68l87 48H75z" fill="#075e33" />
    <path d="M-4 247h158l14 10H-18z" fill="#00000040" />
  </g>
);

const cooler = (x: number, y: number) => (
  <>
    <path d={`M${x} ${y - 54}h44v54h-44z`} fill={'var(--blue)'} />
    <path d={`M${x - 3} ${y - 62}h50v10h-50z`} fill="#fff" />
    <path d={`M${x + 18} ${y - 14}h12v8h-12z`} fill={silverShade} />
  </>
);

const lying = (
  <g transform="translate(150 240)">
    <path d="M60-8h64" stroke="#3e6158" strokeWidth="14" strokeLinecap="round" />
    <path d="M124-10l0-8" stroke="#7a4a21" strokeWidth="9" strokeLinecap="round" />
    <path d="M10-10h48" stroke="var(--lime)" strokeWidth="22" strokeLinecap="round" />
    <circle cx="-16" cy="-12" r="12" fill="#b9815c" />
    <path d="M-28-14a12 12 0 0 1 10-10l-4 22z" fill="#2a1c16" />
  </g>
);

export const heat = {
  'heat-morning': (
    <Situated>
      {outdoors}
      <Pose x={120} y={250} scale={1.45} {...poses.standing} />
      <Pose x={226} y={250} scale={1.45} left {...poses.pointing} />
      <text x="120" y="78" fill="var(--ink)" fontSize="19" textAnchor="middle">
        Luis, día 1
      </text>
    </Situated>
  ),
  'heat-water': (
    <Situated>
      {outdoors}
      {shade(80)}
      {cooler(178, 248)}
      <Pose x={128} y={250} scale={1.2} {...poses.sitting} />
      <path d="M144 194h10l-2 16h-6z" fill="#8fd3e8" />
    </Situated>
  ),
  'heat-signs': (
    <Situated>
      {outdoors}
      <Person x={200} y={262} scale={0.62} outfit={{ shoes: 'worn', vest: 'worn' }} />
      <path
        d="M168 34q-6 10 0 14 7-3 0-14zM234 52q-6 10 0 14 7-3 0-14zM162 66q-6 10 0 14 7-3 0-14z"
        fill="#8fd3e8"
      />
    </Situated>
  ),
  'heat-emergency': (
    <Situated>
      {outdoors}
      {lying}
      <Pose x={92} y={250} scale={1.3} {...poses.kneeling} />
      <Mark tone="stop" x={236} y={132} size={48} />
    </Situated>
  ),
  'heat-confused': (
    <Situated>
      {outdoors}
      <g transform="rotate(8 150 250)">
        <Pose x={150} y={250} scale={1.45} {...poses.standing} />
      </g>
      <Pose x={272} y={250} scale={1.45} left {...poses.standing} />
      <path
        d="M44 46h96q14 0 14 14v26q0 14-14 14h-6l8 18-26-18H44q-14 0-14-14V60q0-14 14-14z"
        fill="#fff"
      />
      <text x="92" y="80" fill="var(--ink)" fontSize="18" textAnchor="middle">
        Estoy bien…
      </text>
    </Situated>
  ),
  'heat-first-aid': (
    <Situated>
      {outdoors}
      {shade(110)}
      {lying}
      <Pose x={92} y={250} scale={1.3} {...poses.kneeling} />
      <path
        d="M134 188q8 14 6 26M146 182q8 16 6 30M158 180q8 16 6 32"
        stroke="#8fd3e8"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
      />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
