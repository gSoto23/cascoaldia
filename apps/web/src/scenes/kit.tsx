import type { ReactNode } from 'react';
import { type Outfit, Worker } from '../Worker.js';

export const [skin, skinShade] = ['#b9815c', '#9b6745'];
export const [silver, silverShade] = ['#eef2f1', '#c9d2d1'];
export const [orange, orangeShade] = ['#f08a24', '#cf6d10'];
export const [box, boxShade, wood] = ['#d6a866', '#b4854a', '#8a6233'];
export const [floor, line, tire] = ['#24403a', '#3b5a52', '#081410'];

export const danger = {
  fill: '#e5301f',
  fillOpacity: 0.34,
  stroke: 'var(--red)',
  strokeWidth: 4,
  strokeDasharray: '10 7',
};

const everything: Outfit = {
  helmet: 'worn',
  glasses: 'worn',
  vest: 'worn',
  shoes: 'worn',
  gloves: 'worn',
};

/** Someone standing on `y`. */
interface PersonProps {
  x: number;
  y: number;
  scale?: number;
  outfit?: Outfit;
}

export function Person({ x, y, scale = 0.4, outfit = everything }: PersonProps) {
  return (
    <svg
      x={x - 120 * scale}
      y={y - 395 * scale}
      width={240 * scale}
      height={400 * scale}
      viewBox="0 0 240 400"
    >
      <Worker outfit={outfit} />
    </svg>
  );
}

export function Mark({
  tone,
  x,
  y,
  size,
}: {
  tone: 'go' | 'stop' | 'warn';
  x: number;
  y: number;
  size: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 100})`} fill="none">
      {tone === 'go' ? (
        <>
          <rect x="4" y="4" width="92" height="92" rx="10" fill="var(--green)" />
          <path d="M27 52l16 16 31-35" stroke="#fff" strokeWidth="12" strokeLinecap="round" />
        </>
      ) : tone === 'warn' ? (
        <>
          <path d="M50 8l44 80H6z" fill="var(--yellow)" />
          <path d="M50 36v26M50 72v8" stroke="var(--ink)" strokeWidth="10" />
        </>
      ) : (
        <>
          <path d="M31 4h38l27 27v38L69 96H31L4 69V31z" fill="var(--red)" />
          <path d="M33 33l34 34M67 33L33 67" stroke="#fff" strokeWidth="12" strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

/** Far wider than the drawing, so it reaches the sides of any screen. */
export const warehouse = (
  <>
    <path
      d="M-900 95h2200M-900 171h2200M-560 45v200M-400 45v200M-240 45v200M-80 45v200M80 45v200M240 45v200M400 45v200M560 45v200M720 45v200M880 45v200"
      stroke={line}
      strokeWidth="5"
    />
    <path d="M-900 245h2200v900h-2200z" fill={floor} />
  </>
);
export const floorAbove = <path d="M-900-600h2200v1800h-2200z" fill={floor} />;

/** The buttons of the lesson float over the empty space above. */
export function Situated({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 -50 400 350" aria-hidden="true">
      {children}
    </svg>
  );
}

type Point = [number, number];

interface PoseProps {
  x: number;
  /** Where the feet of the drawing, at 0, touch the floor. */
  y: number;
  scale?: number;
  /** Looks to the left instead of to the right. */
  left?: boolean;
  head: Point;
  shoulder: Point;
  hip: Point;
  /** From the shoulder and from the hip: the joint in the middle, and the end. */
  arms: [Point, Point][];
  legs: [Point, Point][];
  helmet?: boolean;
  shirtColor?: string;
  className?: string;
}

const through = (points: Point[]) => `M${points.map((point) => point.join(' ')).join('L')}`;

/** Someone from the side, doing something. About 100 tall when standing. */
export function Pose(props: PoseProps) {
  const { x, y, scale = 1, left, head, shoulder, hip, arms, legs, helmet = true } = props;
  const { shirtColor = 'var(--lime)', className } = props;
  const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <g transform={`translate(${x} ${y}) scale(${left ? -scale : scale} ${scale})`}>
      <g className={className}>
        {legs.map(([knee, foot], i) => (
          <g key={i}>
            <path
              d={through([hip, knee, foot])}
              {...limb}
              stroke={i === 0 ? '#1a302b' : '#3e6158'}
              strokeWidth="12"
            />
            <path
              d={through([foot, [foot[0] + 8, foot[1]]])}
              {...limb}
              stroke="#7a4a21"
              strokeWidth="9"
            />
          </g>
        ))}
        <path d={through([hip, shoulder])} {...limb} stroke={shirtColor} strokeWidth="22" />
        {arms.map(([elbow, hand], i) => (
          <g key={i}>
            <path
              d={through([shoulder, elbow, hand])}
              {...limb}
              stroke={i === 0 ? '#234a65' : '#2e5a78'}
              strokeWidth="9"
            />
            <circle cx={hand[0]} cy={hand[1]} r="6" fill={orange} />
          </g>
        ))}
        <circle cx={head[0]} cy={head[1]} r="11" fill={skin} />
        {helmet ? (
          <path d={`M${head[0] - 13} ${head[1] - 3}a13 13 0 0 1 26 0h5v4h-31z`} fill="#fff" />
        ) : (
          <path d={`M${head[0] - 12} ${head[1]}a12 12 0 0 1 23-5z`} fill="#2a1c16" />
        )}
      </g>
    </g>
  );
}

const standingLegs: [Point, Point][] = [
  [
    [-4, -26],
    [-6, -4],
  ],
  [
    [5, -26],
    [6, -4],
  ],
];

/** The ones that repeat. */
export const poses = {
  standing: {
    head: [2, -96],
    shoulder: [0, -76],
    hip: [0, -48],
    arms: [
      [
        [-5, -60],
        [-3, -44],
      ],
      [
        [7, -60],
        [10, -45],
      ],
    ],
    legs: standingLegs,
  },
  pointing: {
    head: [2, -96],
    shoulder: [0, -76],
    hip: [0, -48],
    arms: [
      [
        [-5, -60],
        [-3, -44],
      ],
      [
        [16, -74],
        [32, -78],
      ],
    ],
    legs: standingLegs,
  },
  carrying: {
    head: [2, -96],
    shoulder: [0, -76],
    hip: [0, -48],
    arms: [
      [
        [6, -58],
        [22, -56],
      ],
      [
        [8, -56],
        [24, -52],
      ],
    ],
    legs: standingLegs,
  },
  walking: {
    head: [4, -95],
    shoulder: [1, -75],
    hip: [0, -48],
    arms: [
      [
        [-10, -62],
        [-12, -46],
      ],
      [
        [12, -62],
        [18, -50],
      ],
    ],
    legs: [
      [
        [-6, -26],
        [-18, -6],
      ],
      [
        [9, -28],
        [14, -4],
      ],
    ],
  },
  squatting: {
    head: [10, -66],
    shoulder: [4, -47],
    hip: [-12, -24],
    arms: [
      [
        [14, -32],
        [28, -20],
      ],
      [
        [16, -30],
        [30, -16],
      ],
    ],
    legs: [
      [
        [8, -26],
        [0, -4],
      ],
      [
        [12, -26],
        [6, -4],
      ],
    ],
  },
  bending: {
    head: [32, -56],
    shoulder: [21, -52],
    hip: [-6, -46],
    arms: [
      [
        [25, -34],
        [28, -18],
      ],
      [
        [28, -34],
        [32, -16],
      ],
    ],
    legs: standingLegs,
  },
  kneeling: {
    head: [24, -44],
    shoulder: [12, -34],
    hip: [-10, -26],
    arms: [
      [
        [20, -20],
        [26, -40],
      ],
      [
        [24, -18],
        [32, -42],
      ],
    ],
    legs: [
      [
        [2, -5],
        [-18, -4],
      ],
      [
        [6, -5],
        [-14, -4],
      ],
    ],
  },
  sitting: {
    head: [2, -72],
    shoulder: [0, -53],
    hip: [-4, -25],
    arms: [
      [
        [6, -38],
        [14, -30],
      ],
      [
        [9, -36],
        [18, -28],
      ],
    ],
    legs: [
      [
        [16, -24],
        [16, -4],
      ],
      [
        [20, -24],
        [20, -4],
      ],
    ],
  },
} satisfies Record<string, Omit<PoseProps, 'x' | 'y'>>;

/** Words over the dark background. */
export function Words({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text x={x} y={y} fill="#fff" fontSize="17" textAnchor="middle">
      {children}
    </text>
  );
}
