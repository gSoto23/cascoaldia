import type { ReactNode } from 'react';
import { Worker } from './Worker.js';

interface Props {
  title: string;
  /** One fact about the page, under its name. */
  children?: ReactNode;
  /** The main thing to do here. */
  action?: ReactNode;
  /** Other pages. On a phone they go below, because they do not fit next to the drawing. */
  links?: ReactNode;
  drawing: keyof typeof drawings;
}

/** The name of a page over the lime and the tape of a vest. Lower than the one of today. */
export function Banner({ title, children, action, links, drawing }: Props) {
  return (
    <>
      <header className="banner">
        <div>
          <h1>{title}</h1>
          <p>{children}</p>
        </div>
        <div className="row">
          {action}
          {links && <div className="links computer-only">{links}</div>}
        </div>
        <div className={`drawing ${drawing}`} aria-hidden="true">
          {drawings[drawing]}
        </div>
      </header>
      {links && <div className="links phone-only">{links}</div>}
    </>
  );
}

const drawings = {
  people: (
    <>
      <Worker outfit={{ glasses: 'worn', vest: 'worn' }} />
      <Worker outfit={{ helmet: 'worn', vest: 'worn' }} />
      <Worker outfit={{ helmet: 'worn', earplugs: 'worn' }} />
    </>
  ),
  contractors: (
    <>
      <Worker outfit={{ helmet: 'worn', vest: 'worn' }} />
      <svg viewBox="0 0 150 200">
        <path d="M34 8h84l26 26v158H34z" fill="var(--silver)" />
        <path d="M14 18h82l30 30v152H14z" fill="#fff" />
        <path d="M96 18v30h30z" fill="var(--silver)" />
        <path
          d="M32 66h58M32 86h76M32 106h76"
          stroke="var(--ink)"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <rect x="64" y="122" width="48" height="48" rx="11" fill="var(--green)" />
        <path d="M78 147l8 8 14-17" fill="none" stroke="#fff" strokeWidth="6" />
      </svg>
    </>
  ),
  entries: (
    <>
      <Worker outfit={{ helmet: 'worn', vest: 'worn' }} />
      <svg viewBox="0 0 220 200">
        <path d="M58 116L208 26l10 17L68 133z" fill="#fff" />
        <path
          d="M92 96l10 17-17 10-10-17zM130 73l10 17-17 10-10-17zM168 50l10 17-17 10-10-17zM206 27l10 17-17 10-10-17z"
          fill="var(--ink)"
        />
        <path d="M22 60h64v140H22z" fill="var(--ink)" />
        <path d="M54 60h32v140H54z" fill="#0b1a15" />
        <rect x="32" y="72" width="44" height="44" rx="10" fill="var(--green)" />
        <path d="M44 95l8 8 14-17" fill="none" stroke="#fff" strokeWidth="6" />
        <path d="M34 130h40" stroke="var(--silver)" strokeWidth="6" strokeLinecap="round" />
      </svg>
    </>
  ),
};
