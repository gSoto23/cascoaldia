import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { Icon, Sign } from './signs.js';

/** The menu: at the bottom of a phone, on the left of a computer. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <nav className="menu" aria-label="Principal">
        <span className="brand">
          <Icon name="helmet" size={30} /> Casco al Día
        </span>
        <NavLink to="/personal">
          <Icon name="person" size={26} /> Personal
        </NavLink>
        {/* On a phone, the way in is at the top of the people. */}
        <NavLink to="/contratistas" className="wide">
          <Icon name="document" size={26} /> Contratistas
        </NavLink>
        <NavLink to="/entregar" className="center">
          <Sign tone="do" show="gloves" size={76} /> <span>Entregar equipo</span>
        </NavLink>
        <NavLink to="/ajustes">
          <Icon name="settings" size={26} /> Ajustes
        </NavLink>
      </nav>
      <main className="page">{children}</main>
    </div>
  );
}

export function Back({ to, label = 'Volver' }: { to: string; label?: string }) {
  return (
    <Link className="round" to={to} aria-label={label}>
      <Icon name="back" />
    </Link>
  );
}

/** What a screen shows while its data arrives, or when it did not. */
export function Waiting({
  error,
  onRetry,
}: {
  error?: string | undefined;
  onRetry: () => unknown;
}) {
  if (!error) return <p className="muted">Cargando…</p>;
  return (
    <div className="card stack">
      <p role="alert">{error}</p>
      <button className="pill gray" onClick={() => void onRetry()}>
        Intentar de nuevo
      </button>
    </div>
  );
}
