import {
  type ManagerInput,
  type ManagerList,
  managersSchema,
  type Role,
  roleSchema,
} from '@radarepp/schema';
import { useState } from 'react';
import { useAccount } from './Account.js';
import { explainError, send, useData } from './api.js';
import { Confirm } from './Confirm.js';
import { field, Form } from './Form.js';
import { roleNames } from './roles.js';
import { Waiting } from './Shell.js';

const roleHelp: Record<Role, string> = {
  safety: 'Hace todo, y decide quién entra.',
  warehouse: 'Solo entrega equipo y maneja los pedidos.',
};

/** For the settings of an account. */
export function AccountManagers() {
  const { me } = useAccount();
  const { data, error, reload } = useData(managersSchema, '/managers');
  return (
    <section className="stack">
      <h2>Administradores</h2>
      <p className="muted">
        Entran solo a {me.company.name}, por {location.host}
      </p>
      {data ? (
        <ManagersEditor
          managers={data.managers}
          own={me.email}
          add="/managers"
          each="/managers"
          reload={reload}
        />
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </section>
  );
}

interface EditorProps {
  managers: ManagerList;
  /** Whoever is looking cannot change their own access. */
  own?: string;
  add: string;
  each: string;
  reload: () => Promise<void>;
}

export function ManagersEditor({ managers, own, add, each, reload }: EditorProps) {
  const [message, setMessage] = useState('');
  const [removing, setRemoving] = useState<ManagerList[number]>();
  // A new key empties the form.
  const [count, setCount] = useState(0);

  async function run(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      setMessage(done);
    } catch (problem) {
      setMessage(explainError(problem));
    }
    await reload();
  }

  return (
    <>
      <div>
        {managers.map((manager) => {
          const { id, name, email, role, entered } = manager;
          const other = role === 'safety' ? 'warehouse' : 'safety';
          return (
            <div className="entry" key={id}>
              <div className="line">
                <span className="grow">
                  <b>
                    {name}
                    {email === own && ' (vos)'}
                  </b>
                  <small className="address">{email}</small>
                  <small>{roleNames[role]}</small>
                  {!entered && <small>Todavía no eligió su contraseña</small>}
                </span>
              </div>
              {email !== own && (
                <div className="links">
                  {!entered && (
                    <button
                      className="link"
                      aria-label={`Mandar otra invitación a ${name}`}
                      onClick={() =>
                        void run(
                          () => send(`${each}/${id}/invitation`, {}),
                          `Le mandamos otra invitación a ${name}.`,
                        )
                      }
                    >
                      Mandar otra invitación
                    </button>
                  )}
                  <button
                    className="link"
                    aria-label={`Cambiar a ${name} a ${roleNames[other]}`}
                    onClick={() =>
                      void run(
                        () => send(`${each}/${id}`, { role: other }, 'PUT'),
                        `${name} ahora es de ${roleNames[other]}.`,
                      )
                    }
                  >
                    Cambiar a {roleNames[other]}
                  </button>
                  <button
                    className="link"
                    aria-label={`Quitar a ${name}`}
                    onClick={() => {
                      setRemoving(manager);
                    }}
                  >
                    Quitar
                  </button>
                </div>
              )}
              {removing?.id === id && (
                <Confirm
                  question={`${name} sale de inmediato y no puede volver a entrar. Lo que firmó y aprobó se conserva con su nombre.`}
                  action="Quitar el acceso"
                  onCancel={() => {
                    setRemoving(undefined);
                  }}
                  onConfirm={async () => {
                    setRemoving(undefined);
                    await run(
                      () => send(`${each}/${id}`, undefined, 'DELETE'),
                      `${name} ya no puede entrar.`,
                    );
                  }}
                />
              )}
            </div>
          );
        })}
        {managers.length === 0 && <p>Nadie puede entrar todavía.</p>}
      </div>
      <p role="status">{message}</p>
      <h3>Invitar a alguien</h3>
      <Form
        key={count}
        action="Invitar"
        onSubmit={async (data) => {
          const person: ManagerInput = {
            name: field(data, 'name'),
            email: field(data, 'email'),
            role: roleSchema.parse(data.get('role')),
          };
          try {
            await send(add, person);
            setMessage(`Le mandamos la invitación a ${person.email}.`);
            setCount(count + 1);
            return undefined;
          } catch (problem) {
            return explainError(problem);
          } finally {
            await reload();
          }
        }}
      >
        <label>
          Nombre completo
          <input name="name" minLength={3} maxLength={120} autoComplete="off" required />
        </label>
        <label>
          Correo
          <input name="email" type="email" maxLength={200} autoComplete="off" required />
        </label>
        <fieldset className="choices">
          <legend>¿Qué puede hacer?</legend>
          <ul>
            {roleSchema.options.map((role) => (
              <li key={role}>
                <label>
                  <span className="grow">
                    <b>{roleNames[role]}</b>
                    <small>{roleHelp[role]}</small>
                  </span>
                  <input type="radio" name="role" value={role} required />
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      </Form>
    </>
  );
}
