import type { ReactNode } from 'react';
import {
  box,
  boxShade,
  danger,
  Mark,
  orange,
  Pose,
  poses,
  silver,
  silverShade,
  Situated,
  tire,
  warehouse,
  wood,
  Words,
} from './kit.js';

interface CrateProps {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Its base is on `y`. */
function Crate({ x, y, width, height }: CrateProps) {
  const middle = x + width / 2;
  return (
    <>
      <path d={`M${x} ${y - height}h${width}v${height}h${-width}z`} fill={box} />
      <path d={`M${middle} ${y - height}h${width / 2}v${height}h${-width / 2}z`} fill={boxShade} />
      <path
        d={`M${middle - width * 0.08} ${y - height}h${width * 0.16}v${height * 0.3}h${-width * 0.16}z`}
        fill={wood}
      />
    </>
  );
}

/** A hand truck, going right. */
function HandTruck({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M-14-92H0V-8H34"
        fill="none"
        stroke={orange}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="-2" cy="-10" r="10" fill={tire} />
      <circle cx="-2" cy="-10" r="4" fill={silverShade} />
    </g>
  );
}

const shelf = (
  <>
    <path d="M330 70v175M396 70v175" stroke={silverShade} strokeWidth="7" />
    <path d="M326 118h74M326 180h74" stroke={orange} strokeWidth="8" />
    <Crate x={338} y={114} width={48} height={34} />
    <Crate x={338} y={176} width={48} height={40} />
  </>
);

export const loads = {
  'load-plan': (
    <Situated>
      {warehouse}
      <Pose x={110} y={245} scale={1.4} {...poses.standing} />
      <Crate x={150} y={245} width={96} height={76} />
      <text x="198" y="222" fill="#fff" fontSize="26" textAnchor="middle">
        ?
      </text>
      <HandTruck x={352} y={245} />
    </Situated>
  ),
  'load-box': (
    <Situated>
      {warehouse}
      <Crate x={90} y={245} width={220} height={176} />
      <path d="M112 176h64v44h-64z" fill="#fff" />
      <text x="144" y="205" fill="var(--ink)" fontSize="19" textAnchor="middle">
        28 kg
      </text>
      <rect x="226" y="128" width="58" height="22" rx="11" fill={wood} />
      <path d="M296 232l22-10M296 240l24 2" stroke={silver} strokeWidth="4" strokeLinecap="round" />
      <path d="M200 40v22M188 50l12 12 12-12" stroke="var(--yellow)" strokeWidth="5" fill="none" />
    </Situated>
  ),
  'load-route': (
    <Situated>
      {warehouse}
      {shelf}
      <Crate x={2} y={245} width={48} height={40} />
      <ellipse cx="112" cy="262" rx="38" ry="10" fill="#8fd3e8" />
      <path
        d="M164 276q14-30 30-12t30-10"
        fill="none"
        stroke="var(--yellow)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M232 232h52v6h-52zM232 246h52v6h-52zM236 238h8v8h-8zM272 238h8v8h-8z" fill={wood} />
      <path d="M196 78h66v26h-66z" fill={boxShade} />
      <path d="M228 45v33" stroke={silver} strokeWidth="3" />
      <path d="M196 104l66-26" stroke={wood} strokeWidth="4" />
    </Situated>
  ),
  'load-lift': (
    <Situated>
      {warehouse}
      <Pose x={96} y={245} scale={1.35} {...poses.squatting} />
      <Crate x={128} y={245} width={50} height={40} />
      <Pose x={286} y={245} scale={1.35} {...poses.carrying} />
      <Crate x={302} y={184} width={46} height={36} />
      <path
        d="M196 186q22-26 48-10M244 176l-4-14M244 176l-14 4"
        fill="none"
        stroke="var(--lime)"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </Situated>
  ),
  'load-team': (
    <Situated>
      {warehouse}
      <Pose x={96} y={245} scale={1.35} {...poses.carrying} />
      <Pose x={304} y={245} scale={1.35} left {...poses.carrying} />
      <Crate x={122} y={186} width={156} height={48} />
      <Words x={200} y={94}>
        Uno, dos, tres
      </Words>
    </Situated>
  ),
  'load-twinge': (
    <Situated>
      {warehouse}
      <Crate x={244} y={245} width={60} height={44} />
      <Crate x={306} y={245} width={60} height={44} />
      <Crate x={274} y={201} width={60} height={44} />
      <circle cx="128" cy="182" r="30" {...danger} />
      <Pose x={136} y={245} scale={1.45} {...poses.bending} />
      <Mark tone="stop" x={60} y={96} size={40} />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
