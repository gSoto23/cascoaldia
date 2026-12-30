import type { Me } from '@radarepp/schema';
import { createContext, useContext, useState } from 'react';
import { Link } from 'react-router';
import { roleNames } from './roles.js';
import { auth } from './access.js';

/** Who is inside, for the menu of every screen. */
export const AccountContext = createContext<{ me: Me; onSignOut: () => void } | null>(null);

/** Someone of the warehouse sees only what they hand over and order. */
export const useWarehouse = () => useAccount().me.role === 'warehouse';

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error('Only inside the screens of a manager');
  return account;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();

export function Who() {
  const { me } = useAccount();
  return (
    <div className="account">
      <span className="initials" aria-hidden="true">
        {initials(me.name)}
      </span>
      <span className="grow">
        <b>{me.name}</b>
        <small>{me.email}</small>
        <small>
          {me.company.name}, {me.administrator ? 'súper administrador' : roleNames[me.role]}
        </small>
      </span>
    </div>
  );
}

/** At the end of the menu of a computer. On a phone this is on top of the settings. */
export function AccountMenu() {
  const { me, onSignOut } = useAccount();
  return (
    <>
      <button
        className="initials"
        popoverTarget="account-menu"
        aria-label={`Tu cuenta: ${me.name}`}
      >
        {initials(me.name)}
      </button>
      <div className="account-menu" id="account-menu" popover="auto">
        <Who />
        <Link
          className="line"
          to="/ajustes/cuenta"
          onClick={(event) => {
            event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
          }}
        >
          Tu cuenta
        </Link>
        {me.administrator && (
          <a className="line" href="/cuentas">
            Todas las cuentas
          </a>
        )}
        <button className="line" onClick={onSignOut}>
          Cerrar sesión
        </button>
      </div>
    </>
  );
}

export function AccountSection() {
  const { me, onSignOut } = useAccount();
  const [message, setMessage] = useState('');

  async function closeOthers() {
    const { error } = await auth.revokeOtherSessions();
    setMessage(error ? 'No se pudo. Intentá de nuevo.' : 'Listo: solo queda abierta esta sesión.');
  }

  return (
    <section>
      <h2>Tu cuenta</h2>
      <Who />
      <ul className="list">
        <li>
          <Link className="line" to="/ajustes/segundo-paso">
            <span className="grow">
              <b>Segundo paso: {me.secondStep ? 'encendido' : 'apagado'}</b>
              <small>
                {me.secondStep
                  ? 'Al entrar con tu contraseña se te pide un código de tu celular.'
                  : 'Es opcional. Si alguien consigue tu contraseña, sin tu celular no entra.'}
              </small>
            </span>
            <span className="act">{me.secondStep ? 'Apagarlo' : 'Encenderlo'}</span>
          </Link>
        </li>
        <li className="line">
          <span className="grow">
            <b>Otros celulares y computadoras</b>
            <small role="status">{message || '¿Dejaste tu cuenta abierta en otro lado?'}</small>
          </span>
          <button className="link" onClick={() => void closeOthers()}>
            Cerrar las demás
          </button>
        </li>
      </ul>
      {me.administrator && (
        <a className="pill" href="/cuentas">
          Todas las cuentas
        </a>
      )}
      <button className="pill gray" onClick={onSignOut}>
        Cerrar sesión
      </button>
    </section>
  );
}
