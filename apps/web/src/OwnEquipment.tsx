import type { OwnEquipment as Item, ReplacementInput, ReplacementReason } from '@radarepp/schema';
import { useState } from 'react';
import { explainError, send } from './api.js';
import { ExpirationSign, ExpirationText } from './expiration.js';
import { Form } from './Form.js';

const reasons: [ReplacementReason, string][] = [
  ['worn', 'Se gastó'],
  ['broken', 'Se dañó'],
  ['lost', 'Se me perdió'],
  ['size', 'No me queda bien'],
];

const answers = {
  asked: 'Ya lo pediste. Lo está viendo la persona encargada.',
  ordered: 'Ya lo encargaron. Te avisan cuando llegue.',
  refused: 'No se aprobó el cambio. Preguntale a la persona encargada.',
} as const;

interface Props {
  equipment: Item[];
  today: string;
  onChange: () => Promise<void>;
}

/** What a worker received, and how to ask for another one. */
export function OwnEquipment({ equipment, today, onChange }: Props) {
  const [asking, setAsking] = useState('');
  if (equipment.length === 0) return null;

  return (
    <section className="part stack">
      <h2>Tu equipo</h2>
      <ul className="list">
        {equipment.map(({ id, name, expiresOn, replacement }) => {
          const open = replacement === 'asked' || replacement === 'ordered';
          return (
            <li key={id}>
              <div className="line own">
                <ExpirationSign expiresOn={expiresOn} today={today} size={40} name={name} />
                <span className="grow">
                  <b>{name}</b>
                  <ExpirationText expiresOn={expiresOn} today={today} />
                  {replacement !== 'none' && <small>{answers[replacement]}</small>}
                </span>
                {/* What was never handed out is already in the manager's list. */}
                {expiresOn && !open && asking !== id && (
                  <button
                    className="pill gray small"
                    aria-label={`Pedir otro: ${name}`}
                    onClick={() => {
                      setAsking(id);
                    }}
                  >
                    Pedir otro
                  </button>
                )}
              </div>
              {asking === id && (
                <Form
                  action="Mandar la solicitud"
                  onSubmit={async (form) => {
                    try {
                      await send('/profile/replacements', {
                        equipmentId: id,
                        reason: form.get('reason') as ReplacementReason,
                      } satisfies ReplacementInput);
                      await onChange();
                      setAsking('');
                      return undefined;
                    } catch (problem) {
                      return explainError(problem);
                    }
                  }}
                >
                  <fieldset className="reasons">
                    <legend>¿Por qué necesitás otro?</legend>
                    {reasons.map(([reason, text]) => (
                      <label key={reason}>
                        <input type="radio" name="reason" value={reason} required />
                        {text}
                      </label>
                    ))}
                  </fieldset>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setAsking('');
                    }}
                  >
                    Cancelar
                  </button>
                </Form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
