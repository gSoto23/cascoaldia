import { type Company, companiesSchema, createdSchema } from '@radarepp/schema';
import { type ReactNode, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { Confirm } from './Confirm.js';
import { written } from './dates.js';
import { field, Form } from './Form.js';
import { Footer } from './Footer.js';
import { Logo } from './Logo.js';
import { Back, Waiting } from './Shell.js';
import { Sign } from './signs.js';

const path = '/administration/companies';

/** For who runs the platform: client companies and who enters. Nothing of what is inside. */
export function Administrator({ onSignOut }: { onSignOut: () => void }) {
  const frame = (children: ReactNode) => (
    <div className="whole">
      <main className="page solo">
        <header className="row spread">
          <Logo />
          <button className="link" onClick={onSignOut}>
            Cerrar sesión
          </button>
        </header>
        {children}
      </main>
      <Footer />
    </div>
  );
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/empresas" element={frame(<Companies />)} />
        <Route path="/empresas/nueva" element={frame(<NewCompany />)} />
        <Route path="/empresas/:id" element={frame(<CompanyPage />)} />
        <Route path="*" element={<Navigate to="/empresas" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

function Companies() {
  const { data, error, reload } = useData(companiesSchema, path);
  return (
    <>
      <div className="row spread">
        <h1>Empresas</h1>
        <Link className="pill main small" to="/empresas/nueva">
          Agregar
        </Link>
      </div>
      {data ? (
        <ul className="list">
          {data.companies.map(({ id, name, plan, active, managers }) => (
            <li key={id}>
              <Link className="line" to={`/empresas/${id}`}>
                <span className="grow">
                  <b>{name}</b>
                  <small>
                    {[plan, managers.length === 1 ? '1 encargado' : `${managers.length} encargados`]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </span>
                <State active={active} />
              </Link>
            </li>
          ))}
          {data.companies.length === 0 && <li className="line">Todavía no hay empresas.</li>}
        </ul>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </>
  );
}

const State = ({ active }: { active: boolean }) =>
  active ? (
    <Sign tone="go" show="check" size={32} label="Activa" />
  ) : (
    <Sign tone="stop" show="cross" size={36} label="Apagada" />
  );

function NewCompany() {
  const navigate = useNavigate();
  return (
    <>
      <Back to="/empresas" />
      <h1>Agregar una empresa</h1>
      <Form
        action="Activar la empresa"
        onSubmit={async (data) => {
          try {
            const input = { name: field(data, 'name'), plan: field(data, 'plan'), active: true };
            const { id } = createdSchema.parse(await (await send(path, input)).json());
            await navigate(`/empresas/${id}`);
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <CompanyFields />
      </Form>
    </>
  );
}

const CompanyFields = ({ company }: { company?: Company }) => (
  <>
    <label>
      Nombre de la empresa
      <input
        name="name"
        defaultValue={company?.name}
        minLength={2}
        maxLength={120}
        autoComplete="off"
        required
      />
    </label>
    <label>
      Plan, como lo acordaste con el cliente
      <input name="plan" defaultValue={company?.plan} maxLength={60} autoComplete="off" />
    </label>
  </>
);

function CompanyPage() {
  const { id } = useParams();
  const { data, error, reload } = useData(companiesSchema, path);
  const [message, setMessage] = useState('');
  const [asking, setAsking] = useState(false);
  const company = data?.companies.find((one) => one.id === id);
  if (!company) {
    return (
      <>
        <Back to="/empresas" />
        <Waiting error={data ? 'Esa empresa ya no existe.' : error} onRetry={reload} />
      </>
    );
  }
  const { name, plan, active, createdOn } = company;

  async function save(change: Partial<Pick<Company, 'name' | 'plan' | 'active'>>, done: string) {
    await send(`${path}/${company?.id ?? ''}`, { name, plan, active, ...change }, 'PUT');
    await reload();
    setMessage(done);
  }

  return (
    <>
      <Back to="/empresas" />
      <h1>{name}</h1>
      <div className="line">
        <State active={active} />
        <span className="grow">
          <b>{active ? 'Activa' : 'Apagada'}</b>
          <small>
            {active
              ? `Desde el ${written(createdOn)}`
              : 'Sus encargados no pueden entrar. No se borró nada.'}
          </small>
        </span>
        <button
          className="link"
          onClick={() => {
            if (active) setAsking(true);
            else {
              save({ active: true }, 'Sus encargados ya pueden entrar.').catch(
                (problem: unknown) => {
                  setMessage(explainError(problem));
                },
              );
            }
          }}
        >
          {active ? 'Apagarla' : 'Encenderla'}
        </button>
      </div>
      {asking && (
        <Confirm
          question={`Los encargados de ${name} salen y no pueden entrar. No se borra nada, y la portería sigue trabajando con la última información.`}
          action="Apagar la empresa"
          onCancel={() => {
            setAsking(false);
          }}
          onConfirm={async () => {
            setAsking(false);
            try {
              await save({ active: false }, '');
            } catch (problem) {
              setMessage(explainError(problem));
            }
          }}
        />
      )}
      <p role="status">{message}</p>
      <Managers company={company} reload={reload} />
      <section className="part stack">
        <h2>Datos</h2>
        <Form
          action="Guardar"
          onSubmit={async (data) => {
            try {
              await save({ name: field(data, 'name'), plan: field(data, 'plan') }, 'Guardado.');
              return undefined;
            } catch (problem) {
              return explainError(problem);
            }
          }}
        >
          <CompanyFields company={company} />
        </Form>
      </section>
    </>
  );
}

function Managers({ company, reload }: { company: Company; reload: () => Promise<void> }) {
  const [message, setMessage] = useState('');
  const [removing, setRemoving] = useState<Company['managers'][number]>();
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
    <section className="part stack">
      <h2>Encargados</h2>
      <div>
        {company.managers.map((manager) => (
          <div className="entry" key={manager.id}>
            <div className="line">
              <span className="grow">
                <b>{manager.name}</b>
                <small className="address">{manager.email}</small>
                {!manager.entered && <small>Todavía no eligió su contraseña</small>}
              </span>
            </div>
            <div className="links">
              {!manager.entered && (
                <button
                  className="link"
                  onClick={() =>
                    void run(
                      () => send(`/administration/managers/${manager.id}/invitation`, {}),
                      `Le mandamos otra invitación a ${manager.name}.`,
                    )
                  }
                >
                  Mandar otra invitación
                </button>
              )}
              <button
                className="link"
                aria-label={`Quitar a ${manager.name}`}
                onClick={() => {
                  setRemoving(manager);
                }}
              >
                Quitar
              </button>
            </div>
            {removing?.id === manager.id && (
              <Confirm
                question={`${manager.name} sale de inmediato y no puede volver a entrar. Lo que firmó y aprobó se conserva con su nombre.`}
                action="Quitar el acceso"
                onCancel={() => {
                  setRemoving(undefined);
                }}
                onConfirm={async () => {
                  setRemoving(undefined);
                  await run(
                    () => send(`/administration/managers/${manager.id}`, undefined, 'DELETE'),
                    `${manager.name} ya no puede entrar.`,
                  );
                }}
              />
            )}
          </div>
        ))}
        {company.managers.length === 0 && <p>Nadie puede entrar todavía.</p>}
      </div>
      <p role="status">{message}</p>
      <Form
        key={count}
        action="Invitar"
        onSubmit={async (data) => {
          const person = { name: field(data, 'name'), email: field(data, 'email') };
          try {
            await send(`${path}/${company.id}/managers`, person);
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
          Nombre completo del encargado
          <input name="name" minLength={3} maxLength={120} autoComplete="off" required />
        </label>
        <label>
          Correo
          <input name="email" type="email" maxLength={200} autoComplete="off" required />
        </label>
      </Form>
    </section>
  );
}
