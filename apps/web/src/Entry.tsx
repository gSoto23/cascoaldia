import { type ReactNode, useState } from 'react';
import { Logo } from './Logo.js';
import { Sign } from './signs.js';
import { Worker } from './Worker.js';

/** Everything before signing in: what this is on one side, the form on the other. */
export function Entry({ children }: { children: ReactNode }) {
  return (
    <main className="entrance">
      <section className="pitch">
        <Logo />
        <p className="motto">Sabé quién está al día antes de que entre.</p>
        <Worker outfit={{ helmet: 'worn', vest: 'worn', gloves: 'worn', shoes: 'worn' }} />
        <ul>
          <li>
            <Sign tone="go" show="check" size={38} />
            Equipo entregado y firmado
          </li>
          <li>
            <Sign tone="stop" show="cross" size={38} />
            Pólizas de contratistas vigentes
          </li>
          <li>
            <Sign tone="warn" show="exclamation" size={38} />
            Avisos antes de que algo venza
          </li>
        </ul>
      </section>
      <section className="access">{children}</section>
    </main>
  );
}

interface PasswordProps {
  label: string;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
  help?: string;
}

export function PasswordField({ label, autoComplete, minLength, help }: PasswordProps) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password">
      <label>
        {label}
        <input
          name="password"
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          minLength={minLength}
          aria-describedby={help && 'password-help'}
          required
        />
      </label>
      <button
        type="button"
        className="link"
        onClick={() => {
          setShown(!shown);
        }}
      >
        {shown ? 'Ocultar' : 'Mostrar'}
      </button>
      {help && <small id="password-help">{help}</small>}
    </div>
  );
}

/** As it was typed: a space at the end is part of it. */
export function passwordOf(data: FormData): string {
  const value = data.get('password');
  return typeof value === 'string' ? value : '';
}
