import { logo } from '@radarepp/schema';

/** The rings of a radar and the beam that finds something. */
export function Mark() {
  return (
    <svg className="mark" viewBox="2 4 96 96" aria-hidden="true">
      <path d={logo.rings} fill="currentColor" />
      <path d={logo.beam} fill="var(--strip)" />
    </svg>
  );
}

/** The name, with its second half on a piece of reflective tape. */
export function Logo() {
  return (
    <span className="logo">
      <Mark />
      <svg className="name" viewBox="0 -16 1013 132" role="img" aria-label="RadarEPP">
        <path d={logo.radar} fill="currentColor" />
        <path d={logo.tape} fill="var(--strip)" />
        <path d={logo.epp} transform={`translate(${logo.eppAt})`} fill="var(--ink)" />
      </svg>
    </span>
  );
}
