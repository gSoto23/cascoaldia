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
  tire,
  warehouse,
} from './kit.js';

const stop = (x: number, y: number) => (
  <>
    <rect x={x - 17} y={y - 17} width="34" height="34" rx="4" fill="var(--yellow)" />
    <circle cx={x} cy={y} r="12" fill="var(--red)" />
  </>
);

/** A belt that carries boxes, from the side. */
const conveyor = (
  <>
    <path d="M60 196h12v50H60zM300 196h12v50h-12z" fill={silverShade} />
    <rect x="30" y="168" width="312" height="34" rx="17" fill={tire} />
    <circle cx="47" cy="185" r="11" fill={silver} />
    <circle cx="325" cy="185" r="11" fill={silver} />
    <circle cx="140" cy="185" r="8" fill={silverShade} />
    <circle cx="232" cy="185" r="8" fill={silverShade} />
  </>
);

const Gear = ({ x, y, r }: Record<'x' | 'y' | 'r', number>) => (
  <>
    <circle
      cx={x}
      cy={y}
      r={r}
      fill={silverShade}
      stroke={silver}
      strokeWidth="9"
      strokeDasharray="9 7"
    />
    <circle cx={x} cy={y} r={r * 0.3} fill={tire} />
  </>
);

/** The body of a machine, with its moving parts in sight. */
const body = (
  <>
    <path d="M46 60h308v186H46z" fill="#4c85ab" />
    <path d="M200 60h154v186H200z" fill="#2e5a78" />
    <path d="M64 82h272v112H64z" fill="var(--ink)" />
  </>
);

const padlock = (
  <>
    <path d="M182 128v-20a18 18 0 0 1 36 0v20" fill="none" stroke={silver} strokeWidth="9" />
    <rect x="168" y="126" width="64" height="52" rx="6" fill="var(--red)" />
    <circle cx="200" cy="148" r="7" fill="#fff" />
    <path d="M197 150h6v14h-6z" fill="#fff" />
  </>
);

export const machines = {
  'machine-jam': (
    <Situated>
      {warehouse}
      {conveyor}
      <path d="M160 120h52v48h-52z" fill={box} />
      <path d="M200 112l50 18-18 46-48-18z" fill={boxShade} />
      <Pose x={96} y={245} scale={1.4} {...poses.pointing} />
      {stop(300, 130)}
      <path d="M296 147h8v24h-8z" fill={silverShade} />
      <text x="206" y="92" fill="var(--yellow)" fontSize="19" textAnchor="middle">
        ¡Atascada!
      </text>
    </Situated>
  ),
  'machine-points': (
    <Situated>
      {warehouse}
      {body}
      <circle cx="104" cy="118" r="22" fill={silver} />
      <circle cx="104" cy="162" r="22" fill={silverShade} />
      <path d="M66 140h76" stroke={box} strokeWidth="6" />
      <path d="M176 100h52v12h-52z" fill={silverShade} />
      <path d="M182 112h40l-20 46z" fill={silver} />
      <circle cx="272" cy="112" r="12" fill={silverShade} />
      <circle cx="306" cy="162" r="22" fill={silverShade} />
      <path
        d="M264 103l24-0M260 114l26 58M282 105l44 48"
        stroke={orange}
        strokeWidth="5"
        fill="none"
      />
      <path d="M128 222h160" stroke={silver} strokeWidth="15" />
      <path
        d="M150 214v16M180 214v16M210 214v16M240 214v16M270 214v16"
        stroke={tire}
        strokeWidth="4"
      />
    </Situated>
  ),
  'machine-guard': (
    <Situated>
      {warehouse}
      <path d="M150 60h204v186H150z" fill="#4c85ab" />
      <path d="M250 60h104v186H250z" fill="#2e5a78" />
      <path
        d="M168 84h98v84h-98z"
        fill="var(--ink)"
        stroke="var(--yellow)"
        strokeWidth="4"
        strokeDasharray="9 6"
      />
      <Gear x={202} y={126} r={24} />
      <Gear x={244} y={138} r={15} />
      <path d="M356 246l22-84 12 3-22 82z" fill="var(--yellow)" />
      <rect x="290" y="92" width="44" height="30" rx="4" fill={silver} />
      <path d="M284 100l56 14M284 114l56-14" stroke={box} strokeWidth="8" />
      <Pose x={90} y={245} scale={1.45} {...poses.pointing} />
      <path d="M126 138l14-9 6 30-10-6-8 12z" fill="#2e5a78" />
    </Situated>
  ),
  'machine-who': (
    <Situated>
      {warehouse}
      {body}
      <path d="M64 82h272v112H64z" fill="#ffc21a55" stroke="var(--yellow)" strokeWidth="7" />
      <path
        d="M98 82v112M132 82v112M166 82v112M200 82v112M234 82v112M268 82v112M302 82v112M64 119h272M64 157h272"
        stroke="var(--yellow)"
        strokeWidth="3"
      />
      <Gear x={200} y={138} r={28} />
      {stop(320, 222)}
      <Mark tone="go" x={62} y={202} size={36} />
    </Situated>
  ),
  'machine-stop': (
    <Situated>
      {warehouse}
      <rect x="120" y="70" width="160" height="150" rx="16" fill="var(--yellow)" />
      <circle cx="200" cy="146" r="56" fill="#a51f12" />
      <circle cx="200" cy="138" r="54" fill="var(--red)" />
      <text x="200" y="146" fill="#fff" fontSize="26" textAnchor="middle">
        PARO
      </text>
      <Pose x={66} y={245} scale={1.35} {...poses.pointing} />
    </Situated>
  ),
  'machine-lock': (
    <Situated>
      {warehouse}
      <path d="M120 40h160v205H120z" fill={silverShade} />
      <path d="M200 40h80v205h-80z" fill="#aebab7" />
      <path d="M150 88h100v12H150z" fill={tire} />
      {padlock}
      <path d="M160 188h80v38h-80z" fill="#fff" />
      <text x="200" y="213" fill="var(--ink)" fontSize="16" textAnchor="middle">
        No tocar
      </text>
      <Pose x={340} y={245} scale={1.35} left {...poses.standing} />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
