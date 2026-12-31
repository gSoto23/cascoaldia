import type { ReactNode } from 'react';
import { box, Mark, Pose, poses, silver, silverShade, Situated, tire, warehouse } from './kit.js';

/** Its base is on `y`. About 60 tall. */
const Flame = ({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path
      d="M0-60q4 16 16 28t10 22Q22 0 0 0t-26-12q0-12 12-24 0 8 6 10Q-8-42 0-60z"
      fill="#f2571d"
    />
    <path d="M2-34q2 10 9 16t3 14Q8 0 0 0t-14-8q0-6 7-13 2 5 5 5-2-10 4-18z" fill="var(--yellow)" />
  </g>
);

const smoke = (x: number, y: number, scale = 1) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} fill="#77857f" opacity=".85">
    <circle r="26" />
    <circle cx="30" cy="-10" r="32" />
    <circle cx="68" cy="2" r="26" />
    <circle cx="38" cy="16" r="26" />
  </g>
);

const extinguisher = (
  <>
    <rect x="-34" y="-60" width="68" height="146" rx="22" fill="var(--red)" />
    <path d="M4-60h8q22 0 22 22v102q0 22-22 22H4z" fill="#a51f12" />
    <path d="M-26-10h44v50h-44z" fill="#fff" />
    <path d="M-18 0h28M-18 12h28M-18 24h18" stroke={silverShade} strokeWidth="5" />
    <path d="M-10-76h20v18h-20z" fill={tire} />
    <path d="M-12-78l58-14M-12-84l50-26" stroke={silver} strokeWidth="9" strokeLinecap="round" />
    <circle cx="-24" cy="-74" r="13" fill="#fff" stroke={silverShade} strokeWidth="4" />
    <path d="M-24-74l6-7" stroke="var(--green)" strokeWidth="4" />
    <circle cx="20" cy="-122" r="9" fill="none" stroke="var(--yellow)" strokeWidth="5" />
    <path d="M20-113v20" stroke="var(--yellow)" strokeWidth="5" />
    <path d="M-10-66q-66 10-60 80v34" fill="none" stroke={tire} strokeWidth="10" />
    <path d="M-80 44h20l6 34h-32z" fill={tire} />
  </>
);

const held = <g transform="translate(-2 0) scale(-.42 .42)">{extinguisher}</g>;

/** The arrow points to the side it is on. */
const door = (x: number) => (
  <>
    <path d={`M${x} 100h62v146h-62z`} fill="var(--green)" />
    <path
      d={
        x < 200
          ? `M${x + 46} 158h-30M${x + 28} 146l-12 12 12 12`
          : `M${x + 14} 158h30M${x + 34} 146l12 12-12 12`
      }
      stroke="#fff"
      strokeWidth="7"
      fill="none"
    />
  </>
);

export const fire = {
  'fire-start': (
    <Situated>
      {warehouse}
      {door(10)}
      <path d="M262 194h56l-8 52h-40z" fill={silverShade} />
      <Flame x={290} y={200} scale={1.1} />
      <Pose x={138} y={250} scale={1.45} {...poses.standing} />
    </Situated>
  ),
  'fire-decide': (
    <Situated>
      {warehouse}
      {smoke(210, 20, 1.5)}
      <path d="M210 170h54v76h-54zM268 200h50v46h-50zM322 160h50v86h-50z" fill={box} />
      <Flame x={236} y={204} scale={1.9} />
      <Flame x={296} y={226} scale={1.7} />
      <Flame x={346} y={200} scale={2.1} />
      {door(10)}
      <Pose x={120} y={250} scale={1.4} left {...poses.walking} />
    </Situated>
  ),
  'fire-extinguisher': (
    <Situated>
      {warehouse}
      <g transform="translate(205 150) scale(1.15)">{extinguisher}</g>
    </Situated>
  ),
  'fire-use': (
    <Situated>
      {warehouse}
      <path d="M296 204h52v42h-52z" fill={box} />
      <Flame x={322} y={246} scale={1.25} />
      <Pose x={96} y={250} scale={1.45} {...poses.carrying} />
      <g transform="translate(130 190)">{held}</g>
      <path d="M164 218l134 8v22z" fill="#fff" opacity=".7" />
    </Situated>
  ),
  'fire-kinds': (
    <Situated>
      {warehouse}
      <path d="M26 194h84v52H26zM40 160h56v34H40z" fill={box} />
      <Flame x={68} y={164} scale={0.9} />
      <path d="M156 178h88q0 40-44 40t-44-40z" fill={tire} />
      <path d="M242 182h44v10h-44z" fill={tire} />
      <path d="M150 218h100v28H150z" fill={silver} />
      <Flame x={200} y={182} scale={0.9} />
      <path d="M306 118h70v128h-70z" fill={silverShade} />
      <path d="M344 140l-18 32h14l-6 28 22-36h-14l8-24z" fill="var(--yellow)" />
      <Flame x={341} y={122} scale={0.8} />
    </Situated>
  ),
  'fire-smoke': (
    <Situated>
      {warehouse}
      <path d="M-900-600h2200v690h-2200z" fill="#77857f" opacity=".75" />
      {smoke(20, 90, 1.3)}
      {smoke(150, 84, 1.4)}
      {smoke(290, 92, 1.3)}
      {door(320)}
      <Pose x={130} y={250} scale={1.3} {...poses.bending} />
      <Pose x={234} y={250} scale={1.3} {...poses.bending} />
      <Mark tone="go" x={336} y={52} size={34} />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
