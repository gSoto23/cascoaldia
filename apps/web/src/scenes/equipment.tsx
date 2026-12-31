import type { ReactNode } from 'react';
import {
  Mark,
  orange,
  orangeShade,
  Person,
  Pose,
  poses,
  silver,
  silverShade,
  Situated,
  skin,
  skinShade,
  tire,
  warehouse,
  Words,
} from './kit.js';

const bench = <path d="M-900 214h2200v16h-2200z" fill={silverShade} />;

const helmet = (
  <>
    <path d="M-62 0a62 58 0 0 1 124 0z" fill="#fff" />
    <path d="M10-57a62 58 0 0 1 52 57H10z" fill={silver} />
    <path d="M-12-57h24V0h-24z" fill="#e9eeec" />
    <path d="M-70-2H84q4 10-8 12H-66q-8-4-4-12z" fill="#e9eeec" />
  </>
);

const glove = (
  <>
    <path
      d="M-30 70v-46q-24-20-34-34-4-14 10-10l24 18v-58q8-14 17 0v36-48q8-14 17 0v48-42q8-13 16 0v46-28q8-12 15 0v72l-9 46z"
      fill={orange}
    />
    <path d="M4 70v-50h31l-9 50z" fill={orangeShade} />
    <path d="M-34 66h66v16h-66z" fill={silverShade} />
  </>
);

export const equipment = {
  'epp-helmets': (
    <Situated>
      {warehouse}
      {bench}
      <g transform="translate(104 204)">{helmet}</g>
      <g transform="translate(290 204)">
        {helmet}
        <path d="M24-30q8-6 16 2-6 8-16-2z" fill={silverShade} />
      </g>
      <Words x={104} y={112}>
        Nuevo
      </Words>
      <Words x={290} y={96}>
        Ayer le cayó
      </Words>
      <Words x={290} y={118}>
        una llave
      </Words>
    </Situated>
  ),
  'epp-inspect': (
    <Situated>
      {warehouse}
      {bench}
      <g transform="translate(110 156)">
        {helmet}
        <path d="M-34-38l10 14-8 8 12 15" fill="none" stroke="var(--ink)" strokeWidth="4" />
      </g>
      <g transform="translate(316 122) scale(.95)">
        {glove}
        <path d="M-14 12q12-12 20 2-6 14-20-2z" fill="var(--ink)" />
      </g>
      <path
        d="M52 202q28-6 34-32h46v32q34 4 44 28H52z"
        fill="#7a4a21"
        transform="translate(66 14)"
      />
      <path d="M118 244h126v10H118z" fill={tire} />
      <path d="M204 246q20-4 40 0l4 16q-20 0-44-8z" fill="var(--yellow)" />
    </Situated>
  ),
  'epp-tasks': (
    <Situated>
      {warehouse}
      <Person
        x={200}
        y={262}
        scale={0.6}
        outfit={{
          helmet: 'missing',
          glasses: 'missing',
          vest: 'missing',
          gloves: 'missing',
          shoes: 'missing',
          earplugs: 'missing',
        }}
      />
    </Situated>
  ),
  'epp-earplug': (
    <Situated>
      {warehouse}
      <path
        d="M120 90q50-60 116-20 46 34 22 84-14 24-28 34-8 40-44 34-30-8-20-44-60-14-46-88z"
        fill={skin}
      />
      <path
        d="M148 98q38-44 84-12 32 28 10 62-14 20-26 28"
        fill="none"
        stroke={skinShade}
        strokeWidth="10"
        strokeLinecap="round"
      />
      <ellipse cx="188" cy="140" rx="15" ry="20" fill={skinShade} />
      <g transform="translate(38 0) rotate(-8 100 144)">
        <path d="M112 132h46q16 11 0 24h-46q-8-12 0-24z" fill={orange} />
        <path d="M112 132h12q-6 12 0 24h-12q-8-12 0-24z" fill={orangeShade} />
      </g>
      <path
        d="M322 110q22 32 0 64M346 92q34 50 0 100"
        stroke="var(--yellow)"
        strokeWidth="8"
        strokeLinecap="round"
        fill="none"
      />
    </Situated>
  ),
  'epp-drill': (
    <Situated>
      {warehouse}
      {bench}
      <path d="M260 34h42v180h-42z" fill={silverShade} />
      <path d="M174 34h112v52H174z" fill="#4c85ab" />
      <path d="M196 86h28v22h-28z" fill={silver} />
      <path d="M204 108h12v44l-6 14-6-14z" fill={tire} />
      <path d="M204 118l12 8M204 132l12 8M204 146l12 8" stroke={silver} strokeWidth="3" />
      <path d="M156 178h108v18H156z" fill={silver} />
      <path d="M176 164h70v14h-70z" fill={silverShade} />
      <path
        d="M184 60a30 9 0 1 0 50 0"
        fill="none"
        stroke="var(--yellow)"
        strokeWidth="5"
        transform="translate(0 66)"
      />
      <g transform="translate(104 176) rotate(78) scale(.72)">{glove}</g>
    </Situated>
  ),
  'epp-spare': (
    <Situated>
      {warehouse}
      <path d="M240 60h130v186H240z" fill={silverShade} />
      <path d="M250 72h110v48H250zM250 130h110v48H250zM250 188h110v48H250z" fill="var(--ink)" />
      <Words x={305} y={102}>
        Vacío
      </Words>
      <Pose x={120} y={250} scale={1.5} {...poses.pointing} helmet={false} />
      <Mark tone="warn" x={180} y={72} size={38} />
    </Situated>
  ),
} satisfies Record<string, ReactNode>;
