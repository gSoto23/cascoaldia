import type { ReactNode } from 'react';
import {
  box,
  boxShade,
  Mark,
  orange,
  Pose,
  poses,
  silver,
  silverShade,
  Situated,
  warehouse,
  wood,
  Words,
} from './kit.js';

/** Lines of something that trembles. */
const shaking = (x: number, y: number) => (
  <path
    d={`M${x} ${y}l8 12-8 12 8 12M${x + 14} ${y}l8 12-8 12 8 12`}
    fill="none"
    stroke="var(--yellow)"
    strokeWidth="4"
    strokeLinejoin="round"
  />
);

const table = (x: number) => (
  <>
    <path d={`M${x} 142h176v14H${x}z`} fill={wood} />
    <path d={`M${x + 10} 156h12v92h-12zM${x + 154} 156h12v92h-12z`} fill={boxShade} />
  </>
);

const meeting = (x: number, y: number) => (
  <>
    <path d={`M${x} ${y}h76v76h-76z`} fill="var(--green)" />
    <circle cx={x + 38} cy={y + 32} r="7" fill="#fff" />
    <circle cx={x + 24} cy={y + 38} r="6" fill="#fff" />
    <circle cx={x + 52} cy={y + 38} r="6" fill="#fff" />
    <path
      d={`M${x + 28} ${y + 58}q10-26 20 0zM${x + 15} ${y + 58}q8-20 14 0zM${x + 47} ${y + 58}q8-20 14 0z`}
      fill="#fff"
    />
    <path
      d={`M${x + 8} ${y + 8}l12 12M${x + 68} ${y + 8}l-12 12M${x + 8} ${y + 68}l10-8M${x + 68} ${y + 68}l-10-8`}
      stroke="#fff"
      strokeWidth="6"
    />
  </>
);

const outside = (
  <>
    <path d="M-900-600h2200v1800h-2200z" fill="#6fb3d2" />
    <path d="M-900 210h2200v1000h-2200z" fill="#4e9a5d" />
    <path d="M-900 256h2200v1000h-2200z" fill="#3b7d49" />
  </>
);

export const emergency = {
  'quake-start': (
    <Situated>
      {warehouse}
      <path d="M22 60h74v80H22z" fill="#8fd3e8" stroke={silver} strokeWidth="6" />
      <path d="M50 64l8 26-14 14 16 32" fill="none" stroke="#fff" strokeWidth="3" />
      {table(200)}
      <path d="M200 20v34" stroke={silver} strokeWidth="4" />
      <path d="M172 66l28-14 28 14z" fill="var(--yellow)" transform="rotate(14 200 20)" />
      <Pose x={146} y={250} scale={1.45} {...poses.standing} />
      {shaking(100, 170)}
      {shaking(170, 92)}
    </Situated>
  ),
  'quake-cover': (
    <Situated>
      {warehouse}
      {table(112)}
      <Pose x={192} y={250} scale={1.2} {...poses.kneeling} />
      {shaking(66, 160)}
      {shaking(306, 160)}
      <path d="M96 96h34v24H96zM250 86h30v22h-30z" fill={box} transform="rotate(8 200 100)" />
    </Situated>
  ),
  'quake-racks': (
    <Situated>
      {warehouse}
      <path d="M22 40v206M130 40v206" stroke="#2e5a78" strokeWidth="9" />
      <path d="M16 108h120M16 178h120" stroke={orange} strokeWidth="9" />
      <path d="M32 66h46v38H32zM84 136h42v38H84z" fill={box} />
      <path d="M118 74h44v36h-44z" fill={boxShade} transform="rotate(20 140 90)" />
      <Pose x={200} y={250} scale={1.4} {...poses.standing} />
      <path d="M262 236h112v18H262z" fill="var(--green)" />
      <Words x={318} y={220}>
        Zona segura
      </Words>
      {shaking(166, 150)}
    </Situated>
  ),
  'quake-exit': (
    <Situated>
      {warehouse}
      <path d="M152 74h90v172h-90z" fill="var(--green)" />
      <path d="M160 82h74v164h-74z" fill="#bfe3f0" />
      <path d="M150 44h94v24h-94z" fill="var(--green)" />
      <text x="197" y="62" fill="#fff" fontSize="16" textAnchor="middle">
        SALIDA
      </text>
      <path d="M22 92h72v154H22z" fill={silverShade} />
      <path d="M58 96v150" stroke="var(--ink)" strokeWidth="3" />
      <path d="M52 78l6-10 6 10zM52 82l6 6 6-6z" fill="#fff" />
      <path d="M272 246l24-34 24 12 30-24 32 46z" fill={silver} />
      <path d="M290 216l70-90" stroke={silverShade} strokeWidth="10" />
      <path d="M350 88h40M370 88l-14 60 26-8 4 40" stroke="#111" strokeWidth="4" fill="none" />
      <path d="M386 184l-8 10M386 184l8 11" stroke="var(--yellow)" strokeWidth="5" />
    </Situated>
  ),
  'quake-meeting': (
    <Situated>
      {outside}
      {meeting(286, 74)}
      <path d="M322 150h6v96h-6z" fill={silver} />
      <Pose x={78} y={250} scale={1.35} {...poses.standing} />
      <Pose x={146} y={250} scale={1.35} {...poses.standing} shirtColor="#e9eeec" />
      <Pose x={250} y={250} scale={1.35} left {...poses.pointing} shirtColor={orange} />
      <text x="186" y="88" fill="var(--ink)" fontSize="20" textAnchor="middle">
        ¿Y Marta?
      </text>
    </Situated>
  ),
  'quake-help': (
    <Situated>
      {warehouse}
      <circle cx="238" cy="214" r="33" fill="none" stroke={silver} strokeWidth="7" />
      <circle cx="238" cy="214" r="5" fill={silver} />
      <circle cx="284" cy="238" r="10" fill="none" stroke={silver} strokeWidth="6" />
      <path d="M212 150v48h52" fill="none" stroke="#4c85ab" strokeWidth="10" />
      <Pose x={240} y={232} scale={1.3} {...poses.sitting} helmet={false} shirtColor="#e9eeec" />
      <Pose x={110} y={250} scale={1.45} {...poses.pointing} />
      <Mark tone="go" x={320} y={70} size={42} />
      <Words x={150} y={76}>
        ¿Cómo te ayudo?
      </Words>
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
