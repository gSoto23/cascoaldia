import type { ReactNode } from 'react';
import {
  box,
  boxShade,
  Mark,
  orange,
  Person,
  Pose,
  poses,
  silver,
  silverShade,
  Situated,
  tire,
  warehouse,
  Words,
} from './kit.js';

export const induction = {
  'day-gate': (
    <Situated>
      {warehouse}
      <path d="M206 40h170v206H206z" fill="#2e5a78" />
      <path d="M226 76h130v170H226z" fill="var(--ink)" />
      <text x="291" y="64" fill="#fff" fontSize="17" textAnchor="middle">
        Producción
      </text>
      <path d="M226 110h130M226 144h130M226 178h130M226 212h130" stroke="#3e6158" strokeWidth="3" />
      <Pose x={110} y={250} scale={1.55} {...poses.standing} helmet={false} shirtColor="#dfe5e3" />
      <circle cx="180" cy="110" r="22" fill="var(--blue)" />
      <path d="M168 114a12 12 0 0 1 24 0h4v4h-32v-4z" fill="#fff" />
    </Situated>
  ),
  'day-map': (
    <Situated>
      {warehouse}
      <path d="M30 40h340v220H30z" fill="#fff" />
      <path
        d="M44 54h140v80H44zM44 170h140v76H44zM232 54h124v80H232zM232 170h124v76H232z"
        fill="#cfd8d5"
      />
      <path
        d="M190 54v192M226 54v192M44 140h140M44 164h140M232 140h124M232 164h124"
        stroke="var(--yellow)"
        strokeWidth="4"
      />
      <rect x="318" y="66" width="38" height="38" fill="var(--green)" />
      <path d="M337 72v26M324 85h26" stroke="#fff" strokeWidth="8" />
      <rect x="332" y="138" width="38" height="28" fill="var(--green)" />
      <path d="M338 152h22M352 144l9 8-9 8" stroke="#fff" strokeWidth="5" fill="none" />
      <rect x="50" y="176" width="34" height="38" fill="var(--red)" />
      <path d="M60 188h14v22H60zM64 181h10v5H64z" fill="#fff" />
      <circle cx="208" cy="214" r="11" fill="var(--blue)" />
      <Words x={208} y={30}>
        Tu planta
      </Words>
    </Situated>
  ),
  'day-shortcut': (
    <Situated>
      {warehouse}
      <path d="M-20 262h210l60-40h170v14H256l-60 40H-20z" fill="var(--green)" />
      <path d="M232 128h140v76H232z" fill="#4c85ab" />
      <path d="M302 128h70v76h-70z" fill="#2e5a78" />
      <circle cx="268" cy="166" r="22" fill={silver} />
      <circle cx="268" cy="166" r="8" fill={tire} />
      <path
        d="M214 118v86M392 118v86M210 140h186M210 172h186"
        stroke="var(--yellow)"
        strokeWidth="5"
      />
      <Pose x={90} y={256} scale={1.4} {...poses.standing} />
      <Pose x={176} y={250} scale={1.4} {...poses.pointing} />
    </Situated>
  ),
  'day-signs': (
    <Situated>
      {warehouse}
      <circle cx="84" cy="120" r="46" fill="var(--blue)" />
      <path d="M58 128a26 26 0 0 1 52 0h7v8H51v-8z" fill="#fff" />
      <path d="M200 70l52 92H148z" fill="var(--yellow)" stroke="var(--ink)" strokeWidth="5" />
      <path d="M196 100h8l-2 34h-4zM196 140h8v9h-8z" fill="var(--ink)" />
      <circle cx="316" cy="120" r="42" fill="#fff" stroke="var(--red)" strokeWidth="11" />
      <circle cx="316" cy="98" r="7" fill="var(--ink)" />
      <path
        d="M314 108l-2 20 12 20M312 128l-12 20M304 116l20 4"
        stroke="var(--ink)"
        strokeWidth="6"
        fill="none"
      />
      <path d="M286 90l60 60" stroke="var(--red)" strokeWidth="9" />
      <path d="M96 196h92v48H96z" fill="var(--green)" />
      <path d="M112 220h54M150 206l16 14-16 14" stroke="#fff" strokeWidth="8" fill="none" />
      <path d="M224 188h56v60h-56z" fill="var(--red)" />
      <path d="M242 208h20v34h-20zM246 197h16v7h-16z" fill="#fff" />
    </Situated>
  ),
  'day-cut': (
    <Situated>
      {warehouse}
      <Person
        x={130}
        y={256}
        scale={0.6}
        outfit={{ helmet: 'worn', vest: 'worn', shoes: 'worn' }}
      />
      <path d="M260 92h96v78h-96z" fill="#fff" />
      <path d="M308 104v54M281 131h54" stroke="var(--green)" strokeWidth="16" />
      <path d="M288 92v-12h40v12" fill="none" stroke={silverShade} strokeWidth="8" />
      <path d="M182 150q-7 11 0 16 8-5 0-16z" fill="var(--red)" />
      <text x="308" y="206" fill="#fff" fontSize="19" textAnchor="middle">
        4:55 p. m.
      </text>
    </Situated>
  ),
  'day-odd': (
    <Situated>
      {warehouse}
      <path d="M270 90h84v156h-84z" fill="#4c85ab" />
      <path d="M312 90h42v156h-42z" fill="#2e5a78" />
      <circle cx="292" cy="118" r="9" fill="var(--yellow)" />
      <path
        d="M262 74q-14-20 4-36t2-34M292 74q-14-20 4-36t2-34"
        fill="none"
        stroke={silver}
        strokeWidth="8"
        opacity=".6"
        strokeLinecap="round"
      />
      <path
        d="M240 150l-20-8M240 168h-24M240 186l-20 8"
        stroke="var(--yellow)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <Pose x={110} y={250} scale={1.5} {...poses.standing} />
      <Mark tone="warn" x={150} y={70} size={42} />
      <path d="M10 214h40v32H10z" fill={box} />
      <path d="M30 214h20v32H30z" fill={boxShade} />
      <path d="M0 246h60v5H0z" fill={orange} />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
