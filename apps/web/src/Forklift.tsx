import type { Situation } from '@radarepp/schema';
import type { ReactNode } from 'react';
import { Worker } from './Worker.js';

const [skin, skinShade] = ['#b9815c', '#9b6745'];
const [silver, silverShade] = ['#eef2f1', '#c9d2d1'];
const [orange, orangeShade] = ['#f08a24', '#cf6d10'];
const [box, boxShade, wood] = ['#d6a866', '#b4854a', '#8a6233'];
const [floor, line, tire] = ['#24403a', '#3b5a52', '#081410'];

const danger = {
  fill: '#e5301f',
  fillOpacity: 0.34,
  stroke: 'var(--red)',
  strokeWidth: 4,
  strokeDasharray: '10 7',
};

/** Someone standing on `y`. */
function Person({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <svg
      x={x - 120 * scale}
      y={y - 395 * scale}
      width={240 * scale}
      height={400 * scale}
      viewBox="0 0 240 400"
    >
      <Worker
        outfit={{ helmet: 'worn', glasses: 'worn', vest: 'worn', shoes: 'worn', gloves: 'worn' }}
      />
    </svg>
  );
}

function Mark({ tone, x, y, size }: { tone: 'go' | 'stop'; x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 100})`} fill="none">
      {tone === 'go' ? (
        <>
          <rect x="4" y="4" width="92" height="92" rx="10" fill="var(--green)" />
          <path d="M27 52l16 16 31-35" stroke="#fff" strokeWidth="12" strokeLinecap="round" />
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

function Wheel({ x, r }: { x: number; r: number }) {
  return (
    <>
      <circle cx={x} cy={172 - r} r={r} fill={tire} />
      <circle cx={x} cy={172 - r} r={r * 0.48} fill={silverShade} />
      <circle cx={x} cy={172 - r} r={r * 0.18} fill={tire} />
    </>
  );
}

interface TruckProps {
  x: number;
  /** Rows of boxes on the forks. */
  rows: number;
  raised?: boolean;
  waving?: boolean;
  className?: string;
}

/** From the side, going right, with its wheels on the floor of the warehouse. */
function Truck({ x, rows, raised, waving, className }: TruckProps) {
  return (
    <g transform={`translate(${x} 73)`}>
      <g className={className}>
        <path d={raised ? 'M139-70h13v232h-13z' : 'M139 6h13v156h-13z'} fill={silverShade} />
        {raised && <path d="M136 6h8v156h-8z" fill={silver} />}
        <g transform={raised ? 'translate(0 -104)' : undefined}>
          <g className={raised ? 'lift' : undefined}>
            <path d="M151 92h9v62h66v6h-75z" fill={silver} />
            {Array.from({ length: rows }, (_, row) => (
              <g key={row} transform={`translate(0 ${-36 * row})`}>
                <path d="M162 116h29v34h-29z" fill={box} />
                <path d="M193 116h29v34h-29z" fill={boxShade} />
                <path d="M172 116h8v13h-8zM203 116h8v13h-8z" fill={wood} />
              </g>
            ))}
            {rows > 0 && <path d="M160 151h64v5h-64z" fill={wood} />}
          </g>
        </g>
        <path d="M70 96q0-26 16-26t18 14l2 22H72z" fill="var(--lime)" />
        <path d="M82 60h12v12H82z" fill={skinShade} />
        <path d="M76 42h24v12q0 13-12 13T76 54z" fill={skin} />
        <path d="M73 42q0-17 15-17t15 17h5v5H73z" fill="#fff" />
        <g className={waving ? 'wave' : undefined}>
          <path
            d={waving ? 'M92 82q16-2 20-30' : 'M92 80l26 8'}
            fill="none"
            stroke="var(--lime-shade)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <circle cx={waving ? 113 : 121} cy={waving ? 44 : 89} r="6.5" fill={skin} />
        </g>
        <path d="M126 78l-8 28" stroke={silverShade} strokeWidth="5" strokeLinecap="round" />
        <path d="M12 104q0-14 14-14h40v16h70v46H22q-10 0-10-10z" fill={orange} />
        <path d="M76 106h60v46H76z" fill={orangeShade} />
        <path d="M12 128h54v8H12z" fill="var(--ink)" />
        <path
          d="M40 92L50 12h76l12 94"
          fill="none"
          stroke={silver}
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <path d="M58 0h14v12H58z" fill="var(--yellow)" />
        <Wheel x={40} r={20} />
        <Wheel x={114} r={24} />
      </g>
    </g>
  );
}

/** From above, going right. The front wheels, which it turns around, are at 0,0. */
const truckAbove = (
  <>
    <path d="M22-20h78v8H22zM22 12h78v8H22z" fill={silver} />
    <path d="M34-34h64v68H34z" fill={box} />
    <path d="M34 0h64v34H34z" fill={boxShade} />
    <path d="M64-34h5v68h-5z" fill={wood} />
    <path d="M-12-36h22v10h-22zM-12 26h22v10h-22z" fill={tire} />
    <path d="M-108-20q0-10 10-10h114v60H-98q-10 0-10-10z" fill={orange} />
    <path d="M-108 0H16v30H-98q-10 0-10-10z" fill={orangeShade} />
    <path d="M16-32h8v64h-8z" fill={silverShade} />
    <ellipse cx="-42" rx="13" ry="22" fill="var(--lime)" />
    <circle cx="-40" r="12" fill="#fff" />
    <path d="M-66-24H-4v48h-62zM-25-24v48" fill="none" stroke={silver} strokeWidth="5" />
    <path d="M-104-14h8v28h-8z" fill="var(--ink)" />
  </>
);

const personAbove = (
  <>
    <ellipse rx="13" ry="24" fill="var(--lime)" />
    <path d="M-13 0a13 24 0 0 0 26 0z" fill="var(--lime-shade)" />
    <circle r="13" fill="#fff" />
    <path d="M-13 0a13 13 0 0 0 26 0z" fill={silverShade} />
    <path d="M10-7q9 7 0 14z" fill="#fff" />
  </>
);

/** Far wider than the drawing, so it reaches the sides of any screen. */
const warehouse = (
  <>
    <path
      d="M-900 95h2200M-900 171h2200M-560 45v200M-400 45v200M-240 45v200M-80 45v200M80 45v200M240 45v200M400 45v200M560 45v200M720 45v200M880 45v200"
      stroke={line}
      strokeWidth="5"
    />
    <path d="M-900 245h2200v900h-2200z" fill={floor} />
  </>
);
const floorAbove = <path d="M-900-600h2200v1800h-2200z" fill={floor} />;

/** The buttons of the lesson float over the empty space above. */
function Situated({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 -50 400 350" aria-hidden="true">
      {children}
    </svg>
  );
}

export const situations: Record<Situation, ReactNode> = {
  'forklift-distance': (
    <Situated>
      {warehouse}
      <Truck x={-8} rows={1} className="drive-in" />
      <path
        d="M222 262h94M222 254v16M316 254v16"
        stroke="var(--yellow)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <text x="269" y="287" fill="var(--yellow)" fontSize="17" textAnchor="middle">
        Dejá espacio
      </text>
      <Person x={354} y={248} scale={0.4} />
    </Situated>
  ),
  'forklift-blind': (
    <Situated>
      {warehouse}
      <path d="M100 123L162 83v86z" fill="var(--yellow)" opacity=".8" />
      <Truck x={0} rows={4} />
      <path d="M232 62h800v183H232z" {...danger} />
      <Person x={312} y={248} scale={0.4} />
      <text x="312" y="82" fill="#fff" fontSize="17" textAnchor="middle">
        Aquí no te ve
      </text>
    </Situated>
  ),
  'forklift-turn': (
    <Situated>
      {floorAbove}
      <path d="M-900 236h2200v26h-2200z" fill={line} />
      <path d="M133 105A120 120 0 0 0 181 221L252 125z" {...danger} />
      <g className="turning">
        <g transform="translate(252 125)">{truckAbove}</g>
      </g>
      <g transform="translate(139 203)">{personAbove}</g>
      <Mark tone="stop" x={84} y={186} size={34} />
      <text x="120" y="286" fill="#fff" fontSize="17" textAnchor="middle">
        La parte de atrás se abre
      </text>
    </Situated>
  ),
  'forklift-route': (
    <Situated>
      {floorAbove}
      <path d="M-900 186h2200v70h-2200z" fill="#31564d" />
      <path d="M-900 186h2200M-900 256h2200" stroke="var(--lime)" strokeWidth="6" />
      <path
        d="M296 66h58v12h-58zM296 89h58v12h-58zM296 112h58v12h-58zM296 135h58v12h-58zM296 158h58v12h-58z"
        fill="#fff"
      />
      <g transform="translate(150 118) scale(.8)">
        <g className="drive-by">{truckAbove}</g>
      </g>
      <g transform="translate(190 221) scale(.85)">
        <g className="walk">{personAbove}</g>
      </g>
      <text x="200" y="284" fill="var(--lime)" fontSize="19" textAnchor="middle">
        Tu ruta
      </text>
    </Situated>
  ),
  'forklift-signal': (
    <Situated>
      {warehouse}
      <Truck x={-10} rows={0} waving />
      <path
        d="M108 122h210"
        stroke="var(--lime)"
        strokeWidth="5"
        strokeDasharray="3 12"
        strokeLinecap="round"
      />
      <Person x={340} y={248} scale={0.4} />
      <Mark tone="go" x={206} y={54} size={46} />
    </Situated>
  ),
  'forklift-load': (
    <Situated>
      {warehouse}
      <path d="M168 128h84v117h-84z" {...danger} />
      <Truck x={8} rows={1} raised />
      <Mark tone="stop" x={188} y={170} size={44} />
      <Person x={338} y={248} scale={0.4} />
    </Situated>
  ),
  'forklift-report': (
    <Situated>
      {warehouse}
      <Person x={118} y={250} scale={0.52} />
      <path
        d="M196 62h150q16 0 16 16v72q0 16-16 16H224l-34 26 10-28q-20-2-20-16V78q0-16 16-16z"
        fill="#fff"
      />
      <path
        d="M229 87l25 46h-50z"
        fill="var(--yellow)"
        stroke="var(--yellow)"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M229 101v14" stroke="var(--ink)" strokeWidth="6" strokeLinecap="round" />
      <circle cx="229" cy="126" r="3.5" fill="var(--ink)" />
      <text x="268" y="110" fill="var(--ink)" fontSize="20">
        Casi me
      </text>
      <text x="268" y="134" fill="var(--ink)" fontSize="20">
        golpea
      </text>
    </Situated>
  ),
};
