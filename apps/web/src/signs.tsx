import type { Picture } from '@radarepp/schema';
import type { ReactNode } from 'react';
import { products } from './Worker.js';

/** Blue circle: something to do. Green square: go. Red octagon: stop. Yellow triangle: attention. */
export type Tone = 'do' | 'go' | 'stop' | 'warn';

const shapes: Record<Tone, ReactNode> = {
  do: <circle cx="50" cy="50" r="50" fill="var(--blue)" />,
  go: <rect width="100" height="100" rx="22" fill="var(--green)" />,
  stop: <path d="M29.3 0h41.4L100 29.3v41.4L70.7 100H29.3L0 70.7V29.3z" fill="var(--red)" />,
  warn: (
    <path
      d="M50 14l40 72H10z"
      fill="var(--yellow)"
      stroke="var(--yellow)"
      strokeWidth="16"
      strokeLinejoin="round"
    />
  ),
};

/** Drawn on 100 by 100 with one color, and `hole` for the lines inside. */
const pictures = {
  helmet: (color: string, hole: string) => (
    <>
      <path d="M21 53c0-18 13-31 29-31s29 13 29 31z" fill={color} />
      <path d="M44 21h12v22H44z" fill={hole} />
      <path d="M47 18h6v24h-6z" fill={color} />
      <rect x="13" y="54" width="74" height="9" rx="4.5" fill={color} />
      <path d="M31 67h38c0 13-7 21-19 21s-19-8-19-21z" fill={color} />
    </>
  ),
  glasses: (color: string, hole: string) => (
    <>
      <path
        d="M11 40h78v13c0 11-8 19-18 19-9 0-14-6-16-14-1-4-9-4-10 0-2 8-7 14-16 14-10 0-18-8-18-19z"
        fill={color}
      />
      <path d="M21 49h16M63 49h16" stroke={hole} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  gloves: (color: string, hole: string) => (
    <>
      <path
        d="M35 88V67L20 48c-4-6 4-12 9-7l8 9V23c0-7 10-7 10 0v21-26c0-7 10-7 10 0v26-21c0-7 10-7 10 0v23-13c0-6 9-6 9 0v29c0 8-3 13-7 18v9z"
        fill={color}
      />
      <path d="M34 77h36" stroke={hole} strokeWidth="4.5" />
    </>
  ),
  shoes: (color: string, hole: string) => (
    <>
      <path d="M27 16h29v33l25 12c7 3 9 8 9 15H27z" fill={color} />
      <rect x="25" y="79" width="67" height="8" rx="2" fill={color} />
      <path d="M44 27h14M44 38h14" stroke={hole} strokeWidth="4.5" />
    </>
  ),
  earplugs: (color: string, hole: string) => (
    <>
      <path d="M29 50c0 48 42 48 42 0" fill="none" stroke={color} strokeWidth="6" />
      <path
        d="M18 29c0-14 22-14 22 0v17c0 5-3 8-8 8h-6c-5 0-8-3-8-8zM60 29c0-14 22-14 22 0v17c0 5-3 8-8 8h-6c-5 0-8-3-8-8z"
        fill={color}
      />
      <path d="M18 42h22M60 42h22" stroke={hole} strokeWidth="4" />
    </>
  ),
  vest: (color: string, hole: string) => (
    <>
      <path d="M35 14l15 23 15-23 16 10v62H19V24z" fill={color} />
      <path d="M50 38v48M19 55h62M19 69h62" stroke={hole} strokeWidth="4.5" />
    </>
  ),
  other: (color: string, hole: string) => (
    <>
      <path d="M50 12l32 11v24c0 20-13 34-32 42-19-8-32-22-32-42V23z" fill={color} />
      <path d="M50 34v32M34 50h32" stroke={hole} strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  lock: (color: string, hole: string) => (
    <>
      <path d="M32 46V33a18 18 0 0 1 36 0v13" fill="none" stroke={color} strokeWidth="9" />
      <rect x="20" y="45" width="60" height="42" rx="6" fill={color} />
      <path d="M50 60v13" stroke={hole} strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  message: (color: string, hole: string) => (
    <>
      <path
        d="M50 12c23 0 40 15 40 34S73 80 50 80c-6 0-12-1-17-3L14 88l5-20c-6-6-9-14-9-22 0-19 17-34 40-34z"
        fill={color}
      />
      <path d="M32 46h.1M50 46h.1M68 46h.1" stroke={hole} strokeWidth="10" strokeLinecap="round" />
    </>
  ),
  mail: (color: string, hole: string) => (
    <>
      <rect x="10" y="22" width="80" height="57" rx="7" fill={color} />
      <path
        d="M20 34l30 23 30-23"
        fill="none"
        stroke={hole}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  person: (color: string) => (
    <>
      <circle cx="50" cy="29" r="17" fill={color} />
      <path d="M16 88c1-24 14-36 34-36s33 12 34 36z" fill={color} />
    </>
  ),
  document: (color: string, hole: string) => (
    <>
      <path d="M22 10h38l20 20v60H22z" fill={color} />
      <path d="M36 44h30M36 58h30M36 72h18" stroke={hole} strokeWidth="5.5" strokeLinecap="round" />
    </>
  ),
  settings: (color: string, hole: string) => (
    <>
      <path d="M12 33h76M12 67h76" stroke={color} strokeWidth="9" strokeLinecap="round" />
      <circle cx="35" cy="33" r="13" fill={hole} stroke={color} strokeWidth="9" />
      <circle cx="65" cy="67" r="13" fill={hole} stroke={color} strokeWidth="9" />
    </>
  ),
  search: (color: string) => (
    <path
      d="M43 14a29 29 0 1 0 0 58 29 29 0 0 0 0-58zM64 64l24 24"
      fill="none"
      stroke={color}
      strokeWidth="11"
      strokeLinecap="round"
    />
  ),
  download: (color: string) => (
    <path
      d="M50 12v50M28 42l22 22 22-22M16 86h68"
      fill="none"
      stroke={color}
      strokeWidth="11"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  home: (color: string) => <path d="M50 12L12 46h11v40h20V62h14v24h20V46h11z" fill={color} />,
  barrier: (color: string, hole: string) => (
    <>
      <path d="M12 88V24h15v14h61v14H27v36z" fill={color} />
      <path d="M44 38l-8 14M62 38l-8 14M80 38l-8 14" stroke={hole} strokeWidth="6" />
    </>
  ),
  next: (color: string) => (
    <path d="M12 50h70M54 20l30 30-30 30" fill="none" stroke={color} strokeWidth="13" />
  ),
  back: (color: string) => (
    <path
      d="M62 18L30 50l32 32"
      fill="none"
      stroke={color}
      strokeWidth="12"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
} satisfies Record<Picture, unknown> & Record<string, unknown>;

export type PictureName = keyof typeof pictures;

/** These two fill the whole sign. */
const marks = {
  check: <path d="M31 52l13 13 26-29" fill="none" stroke="#fff" strokeWidth="11" />,
  cross: <path d="M35 35l30 30M65 35L35 65" stroke="#fff" strokeWidth="11" />,
  exclamation: <path d="M50 34v27M50 69v10" stroke="var(--ink)" strokeWidth="10" />,
};

const holes: Record<Tone, string> = {
  do: 'var(--blue)',
  go: 'var(--green)',
  stop: 'var(--red)',
  warn: 'var(--yellow)',
};

export interface SignProps {
  tone: Tone;
  /** A number writes the days left. */
  show: PictureName | keyof typeof marks | number;
  size?: number;
  /** Without it, the sign only repeats what the text next to it says. */
  label?: string | undefined;
}

export function Sign({ tone, show, size, label }: SignProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {shapes[tone]}
      {typeof show === 'number' ? (
        <text x="50" y="79" textAnchor="middle" fontSize="42" fontWeight="700" fill="var(--ink)">
          {show}
        </text>
      ) : show in marks ? (
        marks[show as keyof typeof marks]
      ) : (
        <g transform="translate(19 19) scale(.62)">
          {pictures[show as PictureName](tone === 'warn' ? 'var(--ink)' : '#fff', holes[tone])}
        </g>
      )}
    </svg>
  );
}

/** A drawing without a sign around it. */
export function Icon({ name, size = 24 }: { name: PictureName; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {pictures[name]('currentColor', 'var(--surface, #fff)')}
    </svg>
  );
}

/** The same drawing in two tones, with the light from the left. */
function Drawing({ name, colors }: { name: PictureName; colors: [string, string] }) {
  return (
    <svg viewBox="0 0 100 100">
      {pictures[name](colors[0], 'var(--ink)')}
      <svg x="50" width="50" height="100" viewBox="50 0 50 100">
        {pictures[name](colors[1], 'var(--ink)')}
      </svg>
    </svg>
  );
}

const silver: [string, string] = ['#fff', '#c9d2d1'];
const orange: [string, string] = ['#f08a24', '#cf6d10'];

const scenes = {
  check: <Sign tone="go" show="check" />,
  warning: <Sign tone="warn" show="exclamation" />,
  lock: <Drawing name="lock" colors={silver} />,
  helmet: products.helmet,
  vest: products.vest,
  glasses: <Drawing name="glasses" colors={['#8fd3e8', '#5fb0cc']} />,
  gloves: <Drawing name="gloves" colors={orange} />,
  shoes: <Drawing name="shoes" colors={['#a9703c', '#84532a']} />,
  earplugs: <Drawing name="earplugs" colors={orange} />,
  other: <Drawing name="other" colors={silver} />,
} satisfies Record<Picture, ReactNode> & Record<string, ReactNode>;

interface ScreenProps {
  scene: keyof typeof scenes;
  /** Floats over the scene. */
  top?: ReactNode;
  /** Leaves more room under the scene. */
  short?: boolean;
  children: ReactNode;
}

/** One big drawing: on top on a phone, on the left on a computer. */
export function Screen({ scene, top, short, children }: ScreenProps) {
  return (
    <main className="screen">
      <div className={`scene ${scene} ${short ? 'short' : ''}`} aria-hidden={!top}>
        {scenes[scene]}
        {top && <div className="top">{top}</div>}
      </div>
      <div className="content">{children}</div>
    </main>
  );
}
