import type { Picture, Situation } from '@radarepp/schema';
import type { ReactNode } from 'react';
import { situations } from './scenes/index.js';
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
  bumpcap: (color: string, hole: string) => (
    <>
      <path d="M20 56c0-20 12-34 30-34s30 14 30 34z" fill={color} />
      <path d="M46 54h44c4 0 5 10 0 10H56z" fill={color} />
      <path d="M34 34h22M30 44h30" stroke={hole} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  chinstrap: (color: string, hole: string) => (
    <>
      <path d="M22 42c0-16 12-27 28-27s28 11 28 27z" fill={color} />
      <rect x="14" y="42" width="72" height="8" rx="4" fill={color} />
      <path d="M26 50c2 22 12 34 24 34s22-12 24-34" fill="none" stroke={color} strokeWidth="6" />
      <rect x="37" y="74" width="26" height="15" rx="5" fill={color} />
      <path d="M50 77v9" stroke={hole} strokeWidth="4" />
    </>
  ),
  goggles: (color: string, hole: string) => (
    <>
      <path d="M4 42h12v18H4zM84 42h12v18H84z" fill={color} />
      <path
        d="M26 28h48c9 0 14 6 14 15v14c0 10-6 16-15 16-8 0-11-3-15-8-4-6-12-6-16 0-4 5-7 8-15 8-9 0-15-6-15-16V43c0-9 5-15 14-15z"
        fill={color}
      />
      <path
        d="M26 39h48c3 0 4 2 4 5v12c0 10-13 9-16 3-6-8-18-8-24 0-3 6-16 7-16-3V44c0-3 1-5 4-5z"
        fill={hole}
      />
    </>
  ),
  faceshield: (color: string, hole: string) => (
    <>
      <path d="M20 34c0-14 12-23 30-23s30 9 30 23z" fill={color} />
      <path d="M22 40h56v30c0 12-14 20-28 20s-28-8-28-20z" fill={color} />
      <path d="M31 48h38v21c0 7-9 12-19 12s-19-5-19-12z" fill={hole} />
      <path d="M40 72l18-18" stroke={color} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  weldingmask: (color: string, hole: string) => (
    <>
      <path
        d="M50 9c21 0 32 12 32 30v23c0 9-9 20-21 29H39C27 82 18 71 18 62V39C18 21 29 9 50 9z"
        fill={color}
      />
      <rect x="29" y="34" width="42" height="20" rx="3" fill={hole} />
      <path d="M42 70h16M42 79h16" stroke={hole} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  earmuffs: (color: string, hole: string) => (
    <>
      <path
        d="M22 54V46c0-18 12-30 28-30s28 12 28 30v8"
        fill="none"
        stroke={color}
        strokeWidth="8"
      />
      <rect x="11" y="46" width="25" height="38" rx="11" fill={color} />
      <rect x="64" y="46" width="25" height="38" rx="11" fill={color} />
      <path d="M29 54v22M71 54v22" stroke={hole} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  mask: (color: string, hole: string) => (
    <>
      <path
        d="M22 42L6 33M22 62L6 71M78 42l16-9M78 62l16 9"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M50 26c12 0 20 7 30 10v26c-8 9-18 16-30 16s-22-7-30-16V36c10-3 18-10 30-10z"
        fill={color}
      />
      <path d="M32 47h36M34 59h32" stroke={hole} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  halfmask: (color: string, hole: string) => (
    <>
      <path d="M50 16c9 0 12 14 18 26 6 11 4 34-18 34S26 53 32 42c6-12 9-26 18-26z" fill={color} />
      <circle cx="21" cy="62" r="18" fill={color} stroke={hole} strokeWidth="4" />
      <circle cx="79" cy="62" r="18" fill={color} stroke={hole} strokeWidth="4" />
      <circle cx="50" cy="60" r="8" fill={hole} />
      <path d="M13 62h16M71 62h16" stroke={hole} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  fullmask: (color: string, hole: string) => (
    <>
      <path d="M50 8c22 0 33 13 33 32 0 22-12 45-33 45S17 62 17 40C17 21 28 8 50 8z" fill={color} />
      <path
        d="M50 18c15 0 23 8 23 20 0 8-6 12-14 12H41c-8 0-14-4-14-12 0-12 8-20 23-20z"
        fill={hole}
      />
      <circle cx="20" cy="73" r="16" fill={color} stroke={hole} strokeWidth="4" />
      <circle cx="80" cy="73" r="16" fill={color} stroke={hole} strokeWidth="4" />
      <circle cx="50" cy="67" r="8" fill={hole} />
    </>
  ),
  sleeves: (color: string, hole: string) => (
    <>
      <path d="M16 14h28l-3 72H23zM56 14h28l-7 72H59z" fill={color} />
      <path d="M18 25h25M57 25h25M22 76h20M58 76h20" stroke={hole} strokeWidth="4.5" />
    </>
  ),
  shirt: (color: string, hole: string) => (
    <>
      <path d="M36 14l14 10 14-10 24 14-9 24-10-4v40H31V48l-10 4-9-24z" fill={color} />
      <path d="M50 28v58" stroke={hole} strokeWidth="4" />
      <path d="M58 46h9" stroke={hole} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  coverall: (color: string, hole: string) => (
    <>
      <path
        d="M38 8l12 8 12-8 20 10 4 36H75l-3-14v52H54V66h-8v26H28V40l-3 14H14l4-36z"
        fill={color}
      />
      <path d="M50 20v40M30 50h40" stroke={hole} strokeWidth="4" />
    </>
  ),
  raincoat: (color: string, hole: string) => (
    <>
      <path
        d="M50 8c12 0 18 9 18 19l20 48-14 5-4-9v19H30V71l-4 9-14-5 20-48c0-10 6-19 18-19z"
        fill={color}
      />
      <path d="M50 17c7 0 10 5 10 11s-4 10-10 10-10-4-10-10 3-11 10-11z" fill={hole} />
      <path d="M50 46v40" stroke={hole} strokeWidth="4" />
    </>
  ),
  harness: (color: string, hole: string) => (
    <>
      <path d="M31 10l38 46M69 10L31 56" stroke={color} strokeWidth="9" />
      <path d="M31 10v46M69 10v46" stroke={color} strokeWidth="9" />
      <rect x="20" y="51" width="60" height="12" rx="4" fill={color} />
      <path
        d="M32 61c-8 28 14 32 16 2M68 61c8 28-14 32-16 2"
        fill="none"
        stroke={color}
        strokeWidth="8"
      />
      <circle cx="50" cy="33" r="9" fill={hole} stroke={color} strokeWidth="6" />
    </>
  ),
  trousers: (color: string, hole: string) => (
    <>
      <path d="M26 10h48l8 80H57l-7-50-7 50H18z" fill={color} />
      <path d="M26 21h48M50 22v14" stroke={hole} strokeWidth="4.5" />
    </>
  ),
  apron: (color: string, hole: string) => (
    <>
      <path d="M36 30V22c0-16 28-16 28 0v8" fill="none" stroke={color} strokeWidth="6" />
      <path d="M34 28h32v17c0 5 14 7 14 12v33H20V57c0-5 14-7 14-12z" fill={color} />
      <path d="M36 62h28v14H36z" fill="none" stroke={hole} strokeWidth="4.5" />
    </>
  ),
  belt: (color: string, hole: string) => (
    <>
      <path d="M8 36c14 6 28 8 42 8s28-2 42-8v30c-14 6-28 8-42 8S22 72 8 66z" fill={color} />
      <path d="M26 42v28M74 42v28" stroke={hole} strokeWidth="4" />
      <rect x="39" y="49" width="22" height="19" rx="3" fill={hole} />
    </>
  ),
  lifeline: (color: string, hole: string) => (
    <>
      <path d="M26 38c0 26 48 0 48 26" fill="none" stroke={color} strokeWidth="8" />
      <rect x="13" y="10" width="26" height="32" rx="12" fill={color} />
      <rect x="61" y="60" width="26" height="32" rx="12" fill={color} />
      <rect x="21" y="17" width="10" height="17" rx="5" fill={hole} />
      <rect x="69" y="68" width="10" height="17" rx="5" fill={hole} />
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
  badge: (color: string, hole: string) => (
    <>
      <rect x="20" y="20" width="60" height="70" rx="9" fill={color} />
      <path d="M40 10h20v16H40z" fill={color} />
      <circle cx="50" cy="48" r="10" fill={hole} />
      <path d="M33 76c0-20 34-20 34 0z" fill={hole} />
    </>
  ),
  phone: (color: string, hole: string) => (
    <>
      <rect x="26" y="8" width="48" height="84" rx="11" fill={color} />
      <path d="M34 22h32v48H34z" fill={hole} />
      <circle cx="50" cy="81" r="4.5" fill={hole} />
    </>
  ),
  home: (color: string) => <path d="M50 12L12 46h11v40h20V62h14v24h20V46h11z" fill={color} />,
  barrier: (color: string, hole: string) => (
    <>
      <path d="M12 88V24h15v14h61v14H27v36z" fill={color} />
      <path d="M44 38l-8 14M62 38l-8 14M80 38l-8 14" stroke={hole} strokeWidth="6" />
    </>
  ),
  sound: (color: string) => (
    <>
      <path d="M10 36h18l24-20v68L28 64H10z" fill={color} />
      <path
        d="M66 36q10 14 0 28M78 24q20 26 0 52"
        fill="none"
        stroke={color}
        strokeWidth="9"
        strokeLinecap="round"
      />
    </>
  ),
  video: (color: string) => (
    <path d="M10 26h54v48H10zM70 44l20-14v40L70 56z" fill={color} strokeLinejoin="round" />
  ),
  pause: (color: string) => <path d="M24 16h18v68H24zM58 16h18v68H58z" fill={color} />,
  next: (color: string) => (
    <path d="M12 50h70M54 20l30 30-30 30" fill="none" stroke={color} strokeWidth="13" />
  ),
  cross: (color: string) => <path d="M36 12h28v24h24v28H64v24H36V64H12V36h24z" fill={color} />,
  close: (color: string) => (
    <path d="M26 26l48 48M74 26L26 74" stroke={color} strokeWidth="12" strokeLinecap="round" />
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
const blue: [string, string] = ['#4c85ab', '#2e5a78'];
const gray: [string, string] = ['#8b9793', '#717e7a'];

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
  bumpcap: <Drawing name="bumpcap" colors={blue} />,
  chinstrap: <Drawing name="chinstrap" colors={silver} />,
  goggles: <Drawing name="goggles" colors={['#8fd3e8', '#5fb0cc']} />,
  faceshield: <Drawing name="faceshield" colors={['#8fd3e8', '#5fb0cc']} />,
  weldingmask: <Drawing name="weldingmask" colors={gray} />,
  earmuffs: <Drawing name="earmuffs" colors={orange} />,
  mask: <Drawing name="mask" colors={silver} />,
  halfmask: <Drawing name="halfmask" colors={gray} />,
  fullmask: <Drawing name="fullmask" colors={gray} />,
  sleeves: <Drawing name="sleeves" colors={orange} />,
  shirt: <Drawing name="shirt" colors={blue} />,
  coverall: <Drawing name="coverall" colors={blue} />,
  raincoat: <Drawing name="raincoat" colors={['#ffc21a', '#dba200']} />,
  harness: <Drawing name="harness" colors={orange} />,
  trousers: <Drawing name="trousers" colors={blue} />,
  apron: <Drawing name="apron" colors={['#a9703c', '#84532a']} />,
  belt: <Drawing name="belt" colors={gray} />,
  lifeline: <Drawing name="lifeline" colors={orange} />,
  other: <Drawing name="other" colors={silver} />,
  ...situations,
} satisfies Record<Picture | Situation, ReactNode> & Record<string, ReactNode>;

interface ScreenProps {
  scene: keyof typeof scenes;
  /** Goes in the place of the drawing. */
  video?: ReactNode;
  /** Of the size of the drawing, to touch it. */
  over?: ReactNode;
  /** Floats over the scene. */
  top?: ReactNode;
  /** Leaves more room under the scene. */
  short?: boolean;
  children: ReactNode;
}

/** One big drawing: on top on a phone, on the left on a computer. */
export function Screen({ scene, video, over, top, short, children }: ScreenProps) {
  return (
    <main className="screen">
      <div
        className={
          video
            ? 'scene video'
            : `scene ${scene} ${scene in situations ? 'situation' : ''} ${short ? 'short' : ''}`
        }
        aria-hidden={!top}
      >
        {video || scenes[scene]}
        {over}
        {top && <div className="top">{top}</div>}
      </div>
      <div className="content">{children}</div>
    </main>
  );
}
