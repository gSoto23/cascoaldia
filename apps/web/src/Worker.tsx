import type { Picture } from '@radarepp/schema';
import type { ReactNode } from 'react';

/** What the person has on, and what is missing. The rest is not drawn. */
export type Outfit = Partial<Record<Picture, 'worn' | 'missing'>>;

const [skin, skinShade] = ['#b9815c', '#9b6745'];
const [shirt, shirtShade] = ['#2e5a78', '#234a65'];
const [silver, silverShade] = ['#eef2f1', '#c9d2d1'];
const [orange, orangeShade] = ['#f08a24', '#cf6d10'];

const vest = 'M66 128q14-9 26-11l28 34 28-34q12 2 26 11l-6 112H72z';
const nape = 'M92 117q14 5 28 5t28-5l-28 36z';
const dome = 'M84 58q0-40 36-40t36 40z';
const brim = 'M76 56h88q4 0 4 5t-4 5H76q-4 0-4-5t4-5z';
const hands = 'M29 222h28v24a14 14 0 0 1-28 0zM183 222h28v24a14 14 0 0 1-28 0z';
const boots = 'M70 360h42v35H50q0-31 20-31zM128 360h42v4q20 0 20 31h-62z';
const lenses = 'M92 69h56v6q0 11-12 11-10 0-13-8h-6q-3 8-13 8-12 0-12-11z';

/** The line where something should be. */
function Gap({ d }: { d: string }) {
  return (
    <path d={d} fill="#ffffff55" stroke="var(--red)" strokeWidth="3.5" strokeDasharray="8 6" />
  );
}

export function Worker({ outfit }: { outfit: Outfit }) {
  return (
    <svg className="worker" viewBox="0 0 240 400" aria-hidden="true">
      <Figure outfit={outfit} />
    </svg>
  );
}

interface FigureProps {
  outfit: Outfit;
  /** Arms with an elbow. The one on the right moves with the classes `arm` and `forearm`. */
  moving?: boolean;
  /** Seen from behind. */
  back?: boolean;
  /** In the hand of the arm that moves. */
  holding?: ReactNode;
}

/** For a drawing with more things. Light comes from the left, so the right half is darker. */
export function Figure({ outfit, moving, back, holding }: FigureProps) {
  const { helmet, glasses, gloves, shoes, earplugs, vest: jacket } = outfit;
  return (
    <>
      <path d="M78 232h84l4 138h-36l-10-92-10 92H74z" fill="var(--trousers, #24403a)" />
      <path d="M120 232h42l4 138h-36l-10-92z" fill="var(--trousers-shade, #1a302b)" />

      {shoes === 'worn' ? (
        <>
          <path d="M70 360h42v30H54q0-16 16-20z" fill="#7a4a21" />
          <path d="M128 360h42v10q16 4 16 20h-58z" fill="#5f3817" />
          <path d="M50 388h62v7H50zM128 388h62v7h-62z" fill="var(--ink)" />
        </>
      ) : (
        <>
          <path d="M74 370h38v25H56q0-14 18-17z" fill="#8b9793" />
          <path d="M128 370h38v8q18 3 18 17h-56z" fill="#717e7a" />
        </>
      )}
      {shoes === 'missing' && <Gap d={boots} />}

      {moving ? (
        <>
          <g transform="matrix(-1 0 0 1 240 0)">
            <Arm sleeve={shirt} cuff={shirtShade} hand={skin} line={skinShade} />
          </g>
          <Arm
            className="arm"
            sleeve={shirtShade}
            cuff="#1b3b52"
            hand={skinShade}
            line="#7d5236"
            holding={holding}
          />
        </>
      ) : (
        <>
          <path d="M66 126q-26 6-30 40l-8 62h30l12-50z" fill={shirt} />
          <path d="M174 126q26 6 30 40l8 62h-30l-12-50z" fill={shirtShade} />
        </>
      )}
      <path d="M66 126q30-14 54-14v128H72z" fill={shirt} />
      <path d="M174 126q-30-14-54-14v128h48z" fill={shirtShade} />

      {gloves === 'worn' ? (
        <>
          <path d="M29 222h28v24a14 14 0 0 1-28 0z" fill={orange} />
          <path d="M183 222h28v24a14 14 0 0 1-28 0z" fill={orangeShade} />
        </>
      ) : (
        !moving && (
          <>
            <circle cx="43" cy="240" r="14" fill={skin} />
            <circle cx="197" cy="240" r="14" fill={skinShade} />
          </>
        )
      )}
      {gloves === 'missing' && <Gap d={hands} />}

      <path d="M106 92h28v24q-14 14-28 0z" fill={skinShade} />
      <circle cx="92" cy="77" r="7" fill={skin} />
      <circle cx="148" cy="77" r="7" fill={skinShade} />
      <path d="M92 58h56v24q0 26-28 26T92 82z" fill={skin} />
      <path d="M120 58h28v24q0 26-28 26z" fill={skinShade} />
      {back && (
        <>
          <path d="M91 56h58v26q0 27-29 27T91 82z" fill="#2a1c16" />
          <path d="M120 56h29v26q0 27-29 27z" fill="#1d120e" />
        </>
      )}

      {jacket === 'worn' && (
        <g className="piece">
          <path d={vest} fill="var(--lime)" />
          <path d="M120 151l28-34q12 2 26 11l-6 112h-48z" fill="var(--lime-shade)" />
          {back && (
            <>
              <path d={nape} fill="var(--lime)" />
              <path d="M120 122q16 0 28-5l-28 36z" fill="var(--lime-shade)" />
            </>
          )}
          <path d="M69 178h102l-1 17H70zM71 212h98l-1 17H72z" fill={silver} />
          <path d="M120 178h51l-1 17h-50zM120 212h49l-1 17h-48z" fill={silverShade} />
          {!back && <path d="M120 151v89" stroke="var(--ink)" strokeWidth="2.5" />}
        </g>
      )}
      {jacket === 'missing' && <Gap d={vest} />}

      {earplugs === 'worn' && (
        <>
          <path d="M91 80q2 46 29 46t29-46" fill="none" stroke={orange} strokeWidth="3" />
          <circle cx="90" cy="77" r="6" fill={orange} />
          <circle cx="150" cy="77" r="6" fill={orangeShade} />
        </>
      )}
      {earplugs === 'missing' && (
        <Gap d="M80 77a10 10 0 1 1 20 0 10 10 0 1 1-20 0M140 77a10 10 0 1 1 20 0 10 10 0 1 1-20 0" />
      )}

      {glasses === 'worn' && (
        <>
          <path d={lenses} fill="#1b3b4a" />
          <path d="M98 74h12M128 74h12" stroke="#8fd3e8" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {glasses === 'missing' && <Gap d={lenses} />}

      {helmet === 'worn' ? (
        <g className="piece">
          <Helmet />
        </g>
      ) : (
        <path d="M90 66q-5-38 30-38t30 38q-5-16-14-18-18 6-34 0-8 4-12 18z" fill="#2a1c16" />
      )}
      {helmet === 'missing' && <Gap d={`${dome}${brim}`} />}
    </>
  );
}

interface ArmProps {
  className?: string;
  sleeve: string;
  cuff: string;
  hand: string;
  line: string;
  holding?: ReactNode;
}

/** Hangs from the shoulder. Each half is drawn pointing down, and turns where it starts. */
function Arm({ className, sleeve, cuff, hand, line, holding }: ArmProps) {
  return (
    <g transform="translate(169 146)">
      <g className={className} transform="rotate(-15)">
        <path d="M-19 0a19 19 0 0 1 38 0q0 26-5 54h-28q-5-28-5-54z" fill={sleeve} />
        <g transform="translate(0 54)">
          <g className={className && 'forearm'} transform="rotate(10)">
            <path d="M-9 44h18q5 9 4 19-1 13-12 13t-13-12q-1-10 3-20z" fill={hand} />
            {holding}
            {/* The fingers close over what it holds. */}
            <path d="M-9 48q-9 5-8 15 1 7 6 6 5-1 4-8l5-7z" fill={hand} />
            <path
              d="M3 62v13M-3 62v13M8 61v11"
              fill="none"
              stroke={line}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path d="M-14 0a14 14 0 0 1 28 0q0 20-3 40h-22q-3-20-3-40z" fill={sleeve} />
            <rect x="-13" y="37" width="26" height="9" rx="4" fill={cuff} />
          </g>
        </g>
      </g>
    </g>
  );
}

function Helmet() {
  return (
    <>
      <path d={dome} fill="#fff" />
      <path d="M120 18q36 0 36 40h-36z" fill={silverShade} />
      <path d="M113 14h14v32h-14z" fill={silver} />
      <path d={brim} fill="#fff" />
      <path d="M120 56h44q4 0 4 5t-4 5h-44z" fill={silverShade} />
    </>
  );
}

/** The two that are worth a drawing of their own, large, in the delivery. */
export const products = {
  helmet: (
    <svg viewBox="66 0 108 78">
      <Helmet />
    </svg>
  ),
  vest: (
    <svg viewBox="36 14 228 270">
      <path d="M62 40q26-16 48-20l40 62 40-62q22 4 48 20l22 240H40z" fill="var(--lime)" />
      <path d="M150 82l40-62q22 4 48 20l22 240H150z" fill="var(--lime-shade)" />
      <path d="M52 150h198l3 34H49zM46 214h208l3 34H43zM84 28l28 122H76z" fill={silver} />
      <path
        d="M150 150h100l3 34H150zM150 214h104l3 34H150zM216 28l-28 122h36z"
        fill={silverShade}
      />
      <path d="M150 82v198" stroke="var(--ink)" strokeWidth="4" />
      <path d="M144 172h12M144 200h12M144 236h12" stroke="var(--ink)" strokeWidth="7" />
    </svg>
  ),
};
