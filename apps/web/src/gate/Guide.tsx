import { useEffect, useState } from 'react';
import { Figure, type Outfit } from '../Worker.js';
import type { List } from './Gate.js';
import { isLooked, type Target } from './Station.js';

type Stage = 'scan' | 'ask' | 'back' | 'look' | 'pass' | 'out';

/** Milliseconds of each part. The last one only takes the person back to the start. */
const TIMES: Record<Stage, number> = {
  scan: 3800,
  ask: 2600,
  back: 2000,
  look: 4200,
  pass: 2300,
  out: 100,
};

/** What this station looks for in the people of its list. */
function targetsOf({ checks, people }: List) {
  const targets = new Set<Target>();
  for (const { equipment, face } of people) {
    for (const { picture } of equipment) if (checks[picture]) targets.add(picture);
    if (face) targets.add('face');
  }
  return targets;
}

/** Only what this station does, so nobody learns a step that will not come. */
function stagesOf(targets: Set<Target>): Stage[] {
  const looked = [...targets].filter(isLooked).length;
  return [
    'scan',
    ...(looked < targets.size ? (['ask'] as const) : []),
    ...(looked > 0 ? (['back', 'look'] as const) : []),
    'pass',
    'out',
  ];
}

const captions: { text: string; of: Stage[] }[] = [
  { text: 'Escaneá tu carné', of: ['scan'] },
  { text: 'Contestá en la pantalla', of: ['ask'] },
  { text: 'Retrocedé a la marca y quedate quieto', of: ['back', 'look'] },
  { text: 'Esperá el verde y pasá', of: ['pass', 'out'] },
];

/** How the station works, again and again, while nobody is in front of it. */
export function Guide({ list }: { list: List }) {
  const targets = targetsOf(list);
  const stages = stagesOf(targets);
  const [turn, setTurn] = useState(0);
  const stage = stages[turn % stages.length] ?? 'scan';
  useEffect(() => {
    const timer = setTimeout(() => {
      setTurn(turn + 1);
    }, TIMES[stage]);
    return () => {
      clearTimeout(timer);
    };
  }, [turn, stage]);

  return (
    <section className="guide" aria-label="Cómo funciona">
      <svg viewBox="0 0 640 820" aria-hidden="true">
        <Scene stage={stage} targets={targets} />
      </svg>
      <ol>
        {captions
          .filter(({ of }) => of.some((one) => stages.includes(one)))
          .map(({ text, of }, i) => (
            <li key={text} aria-current={of.includes(stage) ? 'step' : undefined}>
              <b>{i + 1}</b>
              {text}
            </li>
          ))}
      </ol>
    </section>
  );
}

/** The station is at the back and the mark in front, so the two meters go up the screen. */
function Scene({ stage, targets }: { stage: Stage; targets: Set<Target> }) {
  const walking = stage === 'scan' || stage === 'back' || stage === 'pass';
  return (
    <g className={stage}>
      <path d="M-640-640h1920V400H-640z" fill="var(--lime)" />
      <g fill="none" stroke="var(--lime-shade)" strokeWidth="13" opacity="0.45">
        {[90, 160, 230, 300, 370].map((radius) => (
          <circle key={radius} cx="440" cy="52" r={radius} />
        ))}
      </g>
      <path d="M-640 400h1920v1060H-640z" fill="var(--silver)" />

      {/* The way in. */}
      <path d="M34 400V136h148v264z" fill="var(--ink)" />
      <path d="M48 400V150h120v250z" fill={stage === 'pass' ? 'var(--green)' : '#24403a'} />

      <path className="fades of-look" d="M440 52L70 336v440h330z" fill="#fff" fillOpacity="0.45" />

      {/* Where to stand. */}
      <ellipse cx="230" cy="772" rx="150" ry="34" fill="var(--blue)" />
      <ellipse cx="230" cy="772" rx="122" ry="24" fill="none" stroke="#fff" strokeWidth="6" />
      <g className="fades of-back">
        <path d="M440 506v256M426 524l14-18 14 18M426 744l14 18 14-18" {...line} strokeWidth="7" />
        <text x="462" y="646" fontSize="36" fontWeight="700" fill="var(--ink)">
          2 metros
        </text>
      </g>

      <Kiosk stage={stage} />

      <g className="person">
        <g className={walking ? 'walking' : ''}>
          <Figure
            outfit={outfit}
            moving
            back
            holding={
              <g>
                <rect x="-20" y="58" width="42" height="58" rx="7" fill="#fff" />
                <path d="M-20 65q0-7 7-7h28q7 0 7 7v11h-42z" fill="var(--blue)" />
                <path d="M-12 82h11v11h-11zM4 82h11v11H4zM-12 98h11v11h-11zM8 102h7v7H8z" />
              </g>
            }
          />
        </g>
      </g>

      <g className="fades of-look">
        <path className="sweep" d="M76 350h308" stroke="var(--blue)" strokeWidth="8" />
        {(targets.has('helmet') || targets.has('face')) && <Tick x={304} y={362} />}
        {targets.has('vest') && <Tick x={352} y={500} />}
      </g>
    </g>
  );
}

const outfit: Outfit = { helmet: 'worn', vest: 'worn', shoes: 'worn' };

const line = {
  fill: 'none',
  stroke: 'var(--ink)',
  strokeWidth: 5,
  strokeLinecap: 'round',
} as const;

function Tick({ x, y }: { x: number; y: number }) {
  return (
    <g className="tick">
      <rect x={x} y={y} width="56" height="56" rx="14" fill="var(--green)" />
      <path d={`M${x + 14} ${y + 29}l10 10 18-21`} {...line} stroke="#fff" strokeWidth="7" />
    </g>
  );
}

/** The camera on top, a tall screen, and the reader at the height of the hand. */
function Kiosk({ stage }: { stage: Stage }) {
  return (
    <g>
      <path d="M362 488h156l-18-26H380z" fill="var(--ink)" />
      <path d="M425 280h30v190h-30z" fill="#3a5049" />
      <path d="M440 280h15v190h-15z" fill="#2b3f38" />
      <rect x="366" y="76" width="148" height="222" rx="17" fill="var(--ink)" />
      <rect
        x="376"
        y="86"
        width="128"
        height="202"
        rx="10"
        fill={stage === 'pass' ? 'var(--green)' : '#24403a'}
      />
      <circle cx="440" cy="52" r="25" fill="var(--ink)" />
      <circle cx="440" cy="52" r="12" fill={stage === 'look' ? 'var(--red)' : '#5b7a86'} />

      <g className="fades of-ask">
        <rect x="390" y="116" width="100" height="44" rx="12" fill="var(--lime)" />
        <rect x="390" y="174" width="100" height="44" rx="12" fill="var(--silver)" />
        <path d="M430 139l8 8 15-18M432 188l16 16M448 188l-16 16" {...line} />
      </g>
      {/* The person sees themselves. */}
      <g className="fades of-back">
        <rect x="376" y="86" width="128" height="202" rx="10" fill="#dfe8e5" />
        <g transform="translate(386 98) scale(0.45)">
          <Figure outfit={outfit} moving />
        </g>
      </g>
      <g className="fades of-pass">
        <path d="M406 190l24 24 44-56" {...line} stroke="#fff" strokeWidth="15" />
      </g>

      <rect x="388" y="306" width="104" height="66" rx="14" fill="var(--ink)" />
      <rect x="399" y="317" width="82" height="44" rx="8" fill="#5b7a86" />
      <g className="fades of-scan">
        <rect x="399" y="317" width="82" height="44" rx="8" fill="var(--green)" />
        <rect x="400" y="146" width="80" height="80" rx="19" fill="var(--green)" />
        <path d="M421 187l13 13 24-29" {...line} stroke="#fff" strokeWidth="9" />
      </g>
    </g>
  );
}

const MISSING = 900;
const WORN = 1500;

const advice: Partial<Record<Target, string>> = {
  helmet: 'Ponete el casco y mirá al frente',
  vest: 'Ponete el chaleco, sin nada encima',
  face: 'Mirá de frente a la cámara',
};

interface ExampleProps {
  /** Everything this person has to wear. */
  asked: Target[];
  missing: Target[];
}

/** How to show what the camera did not see, one thing after the other. */
export function Example({ asked, missing }: ExampleProps) {
  const [turn, setTurn] = useState(0);
  const worn = turn % 2 === 1;
  useEffect(() => {
    const timer = setTimeout(
      () => {
        setTurn(turn + 1);
      },
      worn ? WORN : MISSING,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [turn, worn]);
  const target = missing[Math.floor(turn / 2) % missing.length];
  if (!target) return null;

  const outfit: Outfit = { shoes: 'worn' };
  for (const one of asked) {
    if (one !== 'face') outfit[one] = one === target && !worn ? 'missing' : 'worn';
  }
  return (
    <div className="example">
      <svg viewBox="10 0 220 400" aria-hidden="true">
        <Figure outfit={outfit} moving />
        {target === 'face' && (
          <path
            className="frame"
            d="M72 50V28h22M168 50V28h-22M72 104v22h22M168 104v22h-22"
            fill="none"
            stroke="var(--blue)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      <p>{advice[target]}</p>
    </div>
  );
}
