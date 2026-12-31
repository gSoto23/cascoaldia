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
  wood,
  Words,
} from './kit.js';

const rack = (
  <>
    <path d="M250 50v196M384 50v196" stroke="#2e5a78" strokeWidth="9" />
    <path d="M244 112h146M244 180h146" stroke={orange} strokeWidth="9" />
  </>
);

const Carton = ({ x, y }: { x: number; y: number }) => (
  <>
    <path d={`M${x} ${y - 38}h50v38h-50z`} fill={box} />
    <path d={`M${x + 25} ${y - 38}h25v38h-25z`} fill={boxShade} />
  </>
);

const sparks = (x: number, y: number) => (
  <path
    d={`M${x} ${y}l-14-12M${x} ${y}l0-19M${x} ${y}l15-11M${x} ${y}l18 5`}
    stroke="var(--yellow)"
    strokeWidth="5"
    strokeLinecap="round"
  />
);

export const hazards = {
  'hazard-hunt': (
    <Situated>
      {warehouse}
      {rack}
      <Carton x={264} y={176} />
      <Carton x={322} y={176} />
      <g transform="rotate(16 268 108)">
        <Carton x={222} y={106} />
      </g>
      <Carton x={318} y={108} />
      <path d="M16 90h58v70H16z" fill={silverShade} />
      <path d="M46 160q-4 40 24 44" fill="none" stroke={tire} strokeWidth="6" />
      {sparks(72, 204)}
      <ellipse cx="180" cy="262" rx="50" ry="12" fill="#1d2b28" />
      <ellipse cx="168" cy="259" rx="20" ry="4" fill="#6b7f79" />
    </Situated>
  ),
  'hazard-hunt-two': (
    <Situated>
      {warehouse}
      <rect x="20" y="70" width="80" height="176" fill="var(--green)" />
      <path d="M26 48h68v20H26z" fill="var(--green)" />
      <text x="60" y="63" fill="#fff" fontSize="14" textAnchor="middle">
        SALIDA
      </text>
      <circle cx="88" cy="160" r="4" fill="#fff" />
      <Carton x={16} y={246} />
      <Carton x={62} y={246} />
      <Carton x={38} y={208} />
      <path
        d="M172 246l34-150M250 246l-34-150M181 206h60M190 168h42M198 132h26"
        stroke={wood}
        strokeWidth="8"
      />
      <path d="M244 206l12 3" stroke="var(--ink)" strokeWidth="7" />
      <path d="M181 206l22 0" stroke={wood} strokeWidth="8" />
      <path d="M208 206l14 9" stroke="#2f5a4d" strokeWidth="13" />
      <path d="M300 128h82v118h-82z" fill="#4c85ab" />
      <circle cx="341" cy="176" r="30" fill="var(--ink)" />
      <circle
        cx="341"
        cy="176"
        r="22"
        fill={silver}
        stroke={silverShade}
        strokeWidth="7"
        strokeDasharray="8 6"
      />
      <path d="M306 122l16-34 8 4-12 34z" fill="var(--yellow)" />
    </Situated>
  ),
  'hazard-cable': (
    <Situated>
      {warehouse}
      <path d="M230 60h110v130H230z" fill={silverShade} />
      <path d="M244 76h82v98h-82z" fill={silver} />
      <path
        d="M286 92l-20 34h16l-6 30 24-38h-16l8-26z"
        fill="var(--yellow)"
        stroke="var(--ink)"
        strokeWidth="3"
      />
      <path d="M284 190q0 50-60 48" fill="none" stroke={tire} strokeWidth="8" />
      {sparks(222, 238)}
      <Pose x={96} y={250} scale={1.5} {...poses.standing} />
    </Situated>
  ),
  'hazard-report': (
    <Situated>
      {warehouse}
      <Pose x={90} y={250} scale={1.5} {...poses.pointing} />
      <rect
        x="196"
        y="40"
        width="136"
        height="206"
        rx="16"
        fill="var(--ink)"
        stroke={silverShade}
        strokeWidth="6"
      />
      <path d="M208 58h112v72H208z" fill="#4c6f65" />
      <ellipse cx="264" cy="108" rx="36" ry="9" fill="#1d2b28" />
      <path d="M208 142h112v20H208zM208 170h112v20H208zM208 198h112v20H208z" fill="#fff" />
      <text x="214" y="157" fill="var(--ink)" fontSize="13">
        Qué
      </text>
      <text x="214" y="185" fill="var(--ink)" fontSize="13">
        Dónde
      </text>
      <text x="214" y="213" fill="var(--ink)" fontSize="13">
        A quién daña
      </text>
    </Situated>
  ),
  'hazard-near': (
    <Situated>
      {warehouse}
      {rack}
      <Carton x={318} y={176} />
      <g transform="rotate(24 200 214)">
        <Carton x={178} y={240} />
      </g>
      <path
        d="M232 104q-26 20-24 78M208 182l-9-13M208 182l9-13"
        fill="none"
        stroke="var(--yellow)"
        strokeWidth="5"
        strokeDasharray="10 7"
      />
      <Pose x={96} y={250} scale={1.5} {...poses.standing} />
      <Words x={104} y={62}>
        ¡Casi!
      </Words>
    </Situated>
  ),
  'hazard-levels': (
    <Situated>
      {warehouse}
      <Pose x={74} y={250} scale={1.35} {...poses.pointing} />
      <ellipse cx="206" cy="258" rx="66" ry="13" fill="#8fd3e8" />
      <path d="M178 192h42l12 60h-66z" fill="var(--yellow)" />
      <path d="M199 204l12 22h-24z" fill="var(--ink)" />
      <path d="M282 98h26v132h-26z" fill={silver} />
      <path d="M295 148h-34v14" fill="none" stroke={silverShade} strokeWidth="13" />
      <path d="M261 176v10M261 200v10" stroke="#8fd3e8" strokeWidth="7" strokeLinecap="round" />
      <Mark tone="warn" x={330} y={70} size={42} />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
