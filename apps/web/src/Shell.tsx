import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { AccountMenu, useWarehouse } from './Account.js';
import { Footer } from './Footer.js';
import { Logo } from './Logo.js';
import { Icon } from './signs.js';

interface ShellProps {
  /** For tables and drawings: uses the whole width of a computer. */
  wide?: boolean;
  /** At the end of the menu, only on a computer. */
  action?: ReactNode;
  children: ReactNode;
}

const all = [
  { to: '/hoy', icon: 'home', name: 'Hoy' },
  { to: '/personal', icon: 'person', name: 'Usuarios' },
  { to: '/contratistas', icon: 'barrier', name: 'Contratistas' },
  { to: '/ingresos', icon: 'document', name: 'Ingresos' },
  { to: '/accidentes', icon: 'cross', name: 'Accidentes' },
  { to: '/ajustes', icon: 'settings', name: 'Ajustes' },
] as const;
/** Pages that are not in the menu, and the one they are opened from. */
const inside: Record<string, string> = {
  pedidos: '/personal',
  entregar: '/personal',
  reportes: '/ingresos',
  'estacion-detenidos': '/ingresos',
  solicitudes: '/personal',
};
const ofWarehouse = [
  { to: '/entregar', icon: 'helmet', name: 'Entregar' },
  { to: '/pedidos', icon: 'document', name: 'Pedidos' },
  { to: '/ajustes/cuenta', icon: 'lock', name: 'Tu cuenta' },
] as const;

/** The menu: at the bottom of a phone, on top on a computer. */
export function Shell({ wide, action, children }: ShellProps) {
  const places = useWarehouse() ? ofWarehouse : all;
  const [, first = ''] = useLocation().pathname.split('/');
  return (
    <div className="shell">
      <nav className="menu" aria-label="Principal">
        <span className="brand">
          <Link to="/hoy">
            <Logo />
          </Link>
        </span>
        {places.map(({ to, icon, name }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => (isActive || inside[first] === to ? 'active' : undefined)}
          >
            <Icon name={icon} /> {name}
          </NavLink>
        ))}
        {action && <span className="action">{action}</span>}
        <AccountMenu />
      </nav>
      <main className={`page ${wide ? 'wide' : ''}`}>{children}</main>
      <Footer />
    </div>
  );
}

interface FormPageProps {
  back: string;
  title: string;
  /** What it is for, next to the fields. */
  hint?: string;
  children: ReactNode;
}

/** What is being filled on one side, and the fields on the other. */
export function FormPage({ back, title, hint, children }: FormPageProps) {
  return (
    <Shell wide>
      <div className="split">
        <header className="stack">
          <Back to={back} />
          <h1>{title}</h1>
          {hint && <p className="muted">{hint}</p>}
        </header>
        <div className="fields">{children}</div>
      </div>
    </Shell>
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
