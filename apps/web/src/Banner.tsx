import type { ReactNode } from 'react';
import { Back } from './Shell.js';
import { Worker } from './Worker.js';

interface Props {
  title: string;
  /** The page this one belongs to, when it is not in the menu. */
  back?: string | undefined;
  /** One fact about the page, under its name. */
  children?: ReactNode;
  /** The main thing to do here. */
  action?: ReactNode;
  /** Other pages. On a phone they go below, because they do not fit next to the drawing. */
  links?: ReactNode;
  drawing: keyof typeof drawings;
}

/** The name of a page over the lime and the tape of a vest. Lower than the one of today. */
export function Banner({ title, back, children, action, links, drawing }: Props) {
  return (
    <>
      <header className="banner">
        <div className="named">
          {back && <Back to={back} />}
          <div>
            <h1>{title}</h1>
            <p>{children}</p>
          </div>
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
  reports: (
    <>
      <Worker outfit={{ glasses: 'worn', vest: 'worn' }} />
      <svg viewBox="0 0 150 200">
        <path d="M36 28h100v172H36z" fill="var(--silver)" />
        <path d="M14 44h100v156H14z" fill="#fff" />
        <path d="M32 66h44M32 84h62" stroke="var(--ink)" strokeWidth="7" strokeLinecap="round" />
        <path d="M32 180v-28h16v28zM56 180v-54h16v54zM80 180v-72h16v72z" fill="var(--ink)" />
        <path d="M80 180v-72h16v72z" fill="var(--green)" />
      </svg>
    </>
  ),
  orders: (
    <>
      <Worker outfit={{ helmet: 'worn', gloves: 'worn' }} />
      <svg viewBox="0 0 150 200">
        <path d="M44 74c0-24 14-38 32-38s32 14 32 38z" fill="#fff" />
        <path d="M76 36c18 0 32 14 32 38H76z" fill="var(--silver)" />
        <rect x="34" y="70" width="84" height="12" rx="6" fill="#fff" />
        <path d="M8 88h134v112H8z" fill="#c98f55" />
        <path d="M75 88h67v112H75z" fill="#ad763f" />
        <path d="M2 80h146v24H2z" fill="#dba66b" />
        <path d="M62 80h26v48H62z" fill="#fff" />
        <path d="M100 172h26M100 184h26" stroke="var(--ink)" strokeWidth="5" />
      </svg>
    </>
  ),
  controls: (
    <>
      <Worker outfit={{ helmet: 'worn', vest: 'worn' }} />
      <svg viewBox="0 0 150 200">
        <path d="M66 176h18v24H66z" fill="#0b1a15" />
        <rect x="6" y="40" width="138" height="138" rx="18" fill="var(--ink)" />
        <path
          d="M30 76h90M30 109h90M30 142h90"
          stroke="#fff"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle cx="98" cy="76" r="13" fill="var(--lime)" />
        <circle cx="52" cy="109" r="13" fill="var(--lime)" />
        <circle cx="84" cy="142" r="13" fill="var(--lime)" />
      </svg>
    </>
  ),
};
