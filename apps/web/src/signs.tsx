import type { ReactNode } from 'react';

/** Blue circle: something to do. Green square: go. Yellow triangle: attention. */
type Tone = 'do' | 'go' | 'warn';

const shapes: Record<Tone, ReactNode> = {
  do: (
    <>
      <circle cx="50" cy="50" r="50" fill="var(--blue)" />
      <circle cx="50" cy="50" r="45" fill="none" stroke="#fff" strokeWidth="2.5" />
    </>
  ),
  go: (
    <>
      <rect width="100" height="100" rx="26" fill="var(--green)" />
      <rect
        x="5"
        y="5"
        width="90"
        height="90"
        rx="21"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
      />
    </>
  ),
  warn: (
    <>
      <path
        d="M50 16l37 66H13z"
        fill="var(--yellow)"
        stroke="var(--yellow)"
        strokeWidth="20"
        strokeLinejoin="round"
      />
      <path
        d="M50 17l36 64H14z"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
    </>
  ),
};

const helmet = (
  <g transform="translate(20 20) scale(.6)">
    <path d="M21 53c0-18 13-31 29-31s29 13 29 31z" fill="#fff" />
    <path d="M44 21h12v22H44z" fill="var(--blue)" />
    <path d="M47 18h6v24h-6z" fill="#fff" />
    <rect x="13" y="54" width="74" height="9" rx="4.5" fill="#fff" />
    <path d="M31 67h38c0 13-7 21-19 21s-19-8-19-21z" fill="#fff" />
  </g>
);

const lock = (
  <g transform="translate(20 20) scale(.6)">
    <path d="M32 46V33a18 18 0 0 1 36 0v13" fill="none" stroke="#fff" strokeWidth="9" />
    <rect x="20" y="45" width="60" height="42" rx="6" fill="#fff" />
    <path d="M50 60v13" stroke="var(--blue)" strokeWidth="7" strokeLinecap="round" />
  </g>
);

const check = (
  <path
    d="M29 52l14 14 28-31"
    fill="none"
    stroke="#fff"
    strokeWidth="11"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const exclamation = (
  <path d="M50 38v20M50 70v1" stroke="var(--ink)" strokeWidth="8" strokeLinecap="round" />
);

const signs = {
  helmet: { tone: 'do', picture: helmet },
  lock: { tone: 'do', picture: lock },
  check: { tone: 'go', picture: check },
  warning: { tone: 'warn', picture: exclamation },
} satisfies Record<string, { tone: Tone; picture: ReactNode }>;

export type SignName = keyof typeof signs;

/** The giant sign bleeds off the top on a phone, and stands on the left on a computer. */
export function Screen({ sign, children }: { sign: SignName; children: ReactNode }) {
  const { tone, picture } = signs[sign];
  return (
    <main className={`screen ${tone}`}>
      <div className="sign">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {shapes[tone]}
          {picture}
        </svg>
      </div>
      <div className="content">{children}</div>
    </main>
  );
}
