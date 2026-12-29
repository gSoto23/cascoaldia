import { type ReactNode, useState } from 'react';
import { Footer } from './Footer.js';
import { Logo } from './Logo.js';
import { Sign } from './signs.js';
import { Worker } from './Worker.js';

const forManagers = {
  motto: 'Sabé quién está al día antes de que entre.',
  points: [
    'Equipo entregado y firmado',
    'Pólizas de contratistas vigentes',
    'Avisos antes de que algo venza',
  ],
};
const forWorkers = {
  motto: 'Tu carné y tus cursos, en tu celular.',
  points: [
    'Tu carné, siempre a mano',
    'Sin la inducción no se entra',
    'Mirá cuándo vence tu curso',
  ],
};

/** Everything before signing in: what this is on one side, the form on the other. */
export function Entry({ worker, children }: { worker?: boolean; children: ReactNode }) {
  const { motto, points } = worker ? forWorkers : forManagers;
  return (
    <div className="entrance">
      <section className="pitch">
        <Logo />
        <p className="motto">{motto}</p>
        <Worker outfit={{ helmet: 'worn', vest: 'worn', gloves: 'worn', shoes: 'worn' }} />
        <ul>
          <li>
            <Sign tone="go" show="check" size={38} />
            {points[0]}
          </li>
          <li>
            <Sign tone="stop" show="cross" size={38} />
            {points[1]}
          </li>
          <li>
            <Sign tone="warn" show="exclamation" size={38} />
            {points[2]}
          </li>
        </ul>
      </section>
      <div className="side">
        <main className="access">{children}</main>
        <Footer />
      </div>
    </div>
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
