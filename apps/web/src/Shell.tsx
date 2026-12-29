import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { AccountMenu } from './Account.js';
import { Logo } from './Logo.js';
import { Icon } from './signs.js';

interface ShellProps {
  /** For tables and drawings: uses the whole width of a computer. */
  wide?: boolean;
  /** At the end of the menu, only on a computer. */
  action?: ReactNode;
  children: ReactNode;
}

/** The menu: at the bottom of a phone, on top on a computer. */
export function Shell({ wide, action, children }: ShellProps) {
  return (
    <div className="shell">
      <nav className="menu" aria-label="Principal">
        <span className="brand">
          <Logo />
        </span>
        <NavLink to="/hoy">
          <Icon name="home" /> Hoy
        </NavLink>
        <NavLink to="/personal">
          <Icon name="person" /> Personal
        </NavLink>
        <NavLink to="/contratistas">
          <Icon name="barrier" /> Contratistas
        </NavLink>
        <NavLink to="/ingresos">
          <Icon name="document" /> Ingresos
        </NavLink>
        <NavLink to="/ajustes">
          <Icon name="settings" /> Ajustes
        </NavLink>
        {action && <span className="action">{action}</span>}
        <AccountMenu />
      </nav>
      <main className={`page ${wide ? 'wide' : ''}`}>{children}</main>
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
    <div className="part stack">
      <p role="alert">{error}</p>
      <button className="pill gray" onClick={() => void onRetry()}>
        Intentar de nuevo
      </button>
    </div>
  );
}
