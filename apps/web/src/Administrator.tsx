import { type Company, companiesSchema, createdSchema } from '@radarepp/schema';
import { type ReactNode, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router';
import { explainError, send, useData } from './api.js';
import {
  AccountBilling,
  AgreementPage,
  ChargePage,
  Charges,
  PlatformSettings,
  PlatformSummary,
  useBilling,
} from './Billing.js';
import { ManagersEditor } from './Managers.js';
import { Confirm } from './Confirm.js';
import { Devices } from './Devices.js';
import { Marks } from './Marks.js';
import { written } from './dates.js';
import { field, Form } from './Form.js';
import { Footer } from './Footer.js';
import { Logo } from './Logo.js';
import { Back, Waiting } from './Shell.js';
import { Icon, Sign } from './signs.js';

const path = '/administration/companies';

const places = [
  { to: '/cuentas', icon: 'home', name: 'Cuentas' },
  { to: '/estaciones', icon: 'barrier', name: 'Estaciones' },
  { to: '/cobros', icon: 'document', name: 'Cobros' },
  { to: '/fotos', icon: 'person', name: 'Fotos' },
  { to: '/configuracion', icon: 'settings', name: 'Configuración' },
] as const;

/** For who runs the platform. What is inside of an account is seen at its address. */
export function Administrator({ onSignOut }: { onSignOut: () => void }) {
  const frame = (children: ReactNode) => (
    <div className="shell">
      <nav className="menu" aria-label="Principal">
        <span className="brand">
          <Link to="/cuentas">
            <Logo />
          </Link>
        </span>
        {places.map(({ to, icon, name }) => (
          <NavLink key={to} to={to}>
            <Icon name={icon} /> {name}
          </NavLink>
        ))}
      </nav>
      <main className="page">{children}</main>
      <Footer />
    </div>
  );
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/cuentas" element={frame(<Companies />)} />
        <Route path="/cuentas/nueva" element={frame(<NewCompany />)} />
        <Route path="/cuentas/:id" element={frame(<CompanyPage />)} />
        <Route path="/cuentas/:id/precio" element={frame(<AgreementPage />)} />
        <Route path="/cobros" element={frame(<Charges />)} />
        <Route path="/cobros/:id" element={frame(<ChargePage />)} />
        <Route path="/estaciones" element={frame(<Devices />)} />
        <Route path="/fotos" element={frame(<Marks />)} />
        <Route path="/configuracion" element={frame(<PlatformSettings onSignOut={onSignOut} />)} />
        <Route path="*" element={<Navigate to="/cuentas" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

function Companies() {
  const { data, error, reload } = useData(companiesSchema, path);
  const { data: billing } = useBilling();
  const about = (id: string) => {
    const account = billing?.accounts.find((one) => one.id === id);
    if (!account) return '';
    const count = account.users.plant + account.users.contractors;
    return `${count} ${count === 1 ? 'usuario activo' : 'usuarios activos'}${account.agreement ? '' : ', sin precio'}`;
  };
  const late = new Set(
    billing?.charges.filter(({ status }) => status === 'overdue').map((one) => one.companyId),
  );
  return (
    <>
      <div className="row spread">
        <h1>Cuentas</h1>
        <Link className="pill main small" to="/cuentas/nueva">
          Agregar
        </Link>
      </div>
      {billing && <PlatformSummary billing={billing} />}
      {data ? (
        <ul className="list">
          {data.companies.map(({ id, name, active }) => (
            <li key={id}>
              <Link className="line" to={`/cuentas/${id}`}>
                <span className="grow">
                  <b>{name}</b>
                  <small>{about(id)}</small>
                  {late.has(id) && <small className="bad">Tiene un cobro vencido</small>}
                </span>
                <State active={active} />
              </Link>
            </li>
          ))}
          {data.companies.length === 0 && <li className="line">Todavía no hay cuentas.</li>}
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
      <Back to="/cuentas" />
      <h1>Agregar una cuenta</h1>
      <Form
        action="Activar la cuenta"
        onSubmit={async (data) => {
          try {
            const input = { ...companyFields(data), active: true };
            const { id } = createdSchema.parse(await (await send(path, input)).json());
            await navigate(`/cuentas/${id}`);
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

const companyFields = (data: FormData) => ({
  name: field(data, 'name'),
  slug: field(data, 'slug').toLowerCase(),
});

/** «Planta Ejemplo» becomes `planta-ejemplo`. */
const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');

function CompanyFields({ company }: { company?: Company }) {
  const [slug, setSlug] = useState(company?.slug ?? '');
  // The address follows the name until someone writes another, or until it is in use.
  const [own, setOwn] = useState(Boolean(company));
  return (
    <>
      <label>
        Nombre de la cuenta
        <input
          name="name"
          defaultValue={company?.name}
          minLength={2}
          maxLength={120}
          autoComplete="off"
          onChange={(event) => {
            if (!own) setSlug(slugOf(event.target.value));
          }}
          required
        />
      </label>
      <label>
        Dirección de la cuenta
        <input
          name="slug"
          value={slug}
          onChange={(event) => {
            setSlug(event.target.value);
            setOwn(event.target.value !== '');
          }}
          minLength={3}
          maxLength={40}
          pattern="[A-Za-z0-9][A-Za-z0-9\-]*[A-Za-z0-9]"
          title="Letras sin tilde, números y guiones"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          aria-describedby="slug-help"
          required
        />
        <small id="slug-help" className="address">
          {company
            ? 'Si la cambiás, dejan de servir los enlaces y los códigos que ya se entregaron.'
            : `Van a entrar por ${location.host}/${slug || 'nombre-de-la-cuenta'}`}
        </small>
      </label>
    </>
  );
}

function CompanyPage() {
  const { id } = useParams();
  const { data, error, reload } = useData(companiesSchema, path);
  const { data: billing } = useBilling();
  const account = billing?.accounts.find((one) => one.id === id);
  const [message, setMessage] = useState('');
  const [asking, setAsking] = useState(false);
  const company = data?.companies.find((one) => one.id === id);
  if (!company) {
    return (
      <>
        <Back to="/cuentas" />
        <Waiting error={data ? 'Esa cuenta ya no existe.' : error} onRetry={reload} />
      </>
    );
  }
  const { name, slug, active, createdOn } = company;

  async function save(change: Partial<Pick<Company, 'name' | 'slug' | 'active'>>, done: string) {
    await send(`${path}/${company?.id ?? ''}`, { name, slug, active, ...change }, 'PUT');
    await reload();
    setMessage(done);
  }

  return (
    <>
      <Back to="/cuentas" />
      <h1>{name}</h1>
      <p className="muted address">
        {location.host}/{slug}
      </p>
      <a className="pill main" href={`/${slug}/`}>
        Entrar a la cuenta
      </a>
      <div className="line">
        <State active={active} />
        <span className="grow">
          <b>{active ? 'Activa' : 'Apagada'}</b>
          <small>
            {active
              ? `Desde el ${written(createdOn)}`
              : 'Sus administradores no pueden entrar. No se borró nada.'}
          </small>
        </span>
        <button
          className="link"
          onClick={() => {
            if (active) setAsking(true);
            else {
              save({ active: true }, 'Sus administradores ya pueden entrar.').catch(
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
          question={`Los administradores de ${name} salen y no pueden entrar. No se borra nada, y la portería sigue trabajando con la última información.`}
          action="Apagar la cuenta"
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
      <p>
        ¿El cliente se va? Primero descargá la{' '}
        <a href={`/${slug}/ajustes/copia`}>copia de todos sus datos</a> y entregásela. Después apagá
        la cuenta.
      </p>
      {billing && account && (
        <AccountBilling
          account={account}
          charges={billing.charges.filter(({ companyId }) => companyId === account.id)}
        />
      )}
      <ManagersEditor
        managers={company.managers}
        add={`${path}/${company.id}/managers`}
        each="/administration/managers"
        reload={reload}
      />
      <section className="part stack">
        <h2>Datos</h2>
        <Form
          action="Guardar"
          onSubmit={async (data) => {
            try {
              await save(companyFields(data), 'Guardado.');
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
