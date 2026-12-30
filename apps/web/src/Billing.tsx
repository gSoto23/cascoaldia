import {
  type Billing,
  billingSchema,
  type Charge,
  type Currency,
  currencySchema,
  money,
  paymentInputSchema,
  type PaymentInput,
  bill,
  isCharged,
  operator,
  periodName,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { Confirm } from './Confirm.js';
import { today, whenExpires, written } from './dates.js';
import { field, Form } from './Form.js';
import { AgreementForm, billingPath, BillTable, PriceSettings } from './Prices.js';
import { Back, Waiting } from './Shell.js';
import { Sign, type Tone } from './signs.js';

export const useBilling = () => useData(billingSchema, billingPath);

const signs = {
  open: { tone: 'do', show: 'other', label: 'Por cobrar' },
  soon: { tone: 'warn', show: 'exclamation', label: 'Por vencer' },
  overdue: { tone: 'stop', show: 'cross', label: 'Vencido' },
  paid: { tone: 'go', show: 'check', label: 'Pagado' },
} as const satisfies Record<string, { tone: Tone; show: string; label: string }>;

const methodNames: Record<PaymentInput['method'], string> = {
  transfer: 'Transferencia',
  sinpe: 'SINPE Móvil',
  card: 'Tarjeta',
  cash: 'Efectivo',
  other: 'Otro',
};

const isOwed = ({ status }: Charge) => status !== 'paid' && status !== 'void';
const capital = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

function when({ status, dueOn }: Charge): string {
  if (status === 'void') return 'Anulado';
  if (status === 'paid') return 'Pagado';
  return status === 'overdue'
    ? `Venció el ${written(dueOn)}`
    : `Vence ${whenExpires(dueOn, today())}`;
}

const left = (charges: Charge[]) =>
  charges.map(({ total, paid, currency }) => ({ amount: total - paid, currency }));

/** Colones and dollars are never added together. */
function sums(amounts: { amount: number; currency: Currency }[]): string {
  const totals = currencySchema.options.flatMap((currency) => {
    const total = amounts
      .filter((one) => one.currency === currency)
      .reduce((sum, { amount }) => sum + amount, 0);
    return total > 0 ? [money(total, currency)] : [];
  });
  return totals.join(' y ') || 'Nada';
}

export function ChargeList({ charges, names }: { charges: Charge[]; names?: Map<string, string> }) {
  return (
    <ul className="list">
      {charges.map((charge) => {
        const { id, companyId, status, total, paid, currency, invoice } = charge;
        return (
          <li key={id}>
            <Link className="line" to={`/cobros/${id}`}>
              {status !== 'void' && <Sign size={34} {...signs[status]} />}
              <span className="grow">
                <b>{names ? names.get(companyId) : capital(periodName(charge))}</b>
                <small>
                  {[names && capital(periodName(charge)), when(charge), !invoice && 'Sin factura']
                    .filter(Boolean)
                    .join('. ')}
                </small>
              </span>
              <span className="amount">
                {money(isOwed(charge) ? total - paid : total, currency)}
              </span>
            </Link>
          </li>
        );
      })}
      {charges.length === 0 && <li className="line muted">No hay cobros.</li>}
    </ul>
  );
}

const views = {
  '': ['Por cobrar', isOwed],
  pagados: ['Pagados', ({ status }: Charge) => status === 'paid'],
  todos: ['Todos', () => true],
} as const satisfies Record<string, [string, (charge: Charge) => boolean]>;
const isView = (key: string): key is keyof typeof views => key in views;

/** The first thing in the screen of the accounts. */
export function PlatformSummary({ billing }: { billing: Billing }) {
  const active = billing.accounts.filter((account) => account.active);
  const month = today().slice(0, 7);
  const coming = active.flatMap(({ agreement, users }) =>
    agreement && isCharged(agreement, month)
      ? [{ amount: bill(agreement, users).total, currency: agreement.prices.currency }]
      : [],
  );
  return (
    <dl className="totals">
      <div>
        <dt>Cuentas activas</dt>
        <dd>{active.length}</dd>
      </div>
      <div>
        <dt>Este mes, hasta hoy</dt>
        <dd>{sums(coming)}</dd>
      </div>
      <div>
        <dt>Por cobrar</dt>
        <dd>{sums(left(billing.charges.filter(isOwed)))}</dd>
      </div>
    </dl>
  );
}

/** Who owes, how much, and who has no price yet. */
export function Charges() {
  const { data, error, reload } = useBilling();
  const [params, setParams] = useSearchParams();
  const asked = params.get('ver') ?? '';
  const view = isView(asked) ? asked : '';
  if (!data) {
    return (
      <>
        <h1>Cobros</h1>
        <Waiting error={error} onRetry={reload} />
      </>
    );
  }
  const names = new Map(data.accounts.map(({ id, name }) => [id, name]));
  const owed = data.charges.filter(isOwed);
  const without = data.accounts.filter(({ active, agreement }) => active && !agreement);
  return (
    <>
      <h1>Cobros</h1>
      <dl className="totals">
        <div>
          <dt>Por cobrar</dt>
          <dd>{sums(left(owed))}</dd>
        </div>
        <div>
          <dt>Vencido</dt>
          <dd className={owed.some(({ status }) => status === 'overdue') ? 'bad' : undefined}>
            {sums(left(owed.filter(({ status }) => status === 'overdue')))}
          </dd>
        </div>
      </dl>
      <div className="chips" role="group" aria-label="Qué cobros">
        {Object.entries(views).map(([key, [name]]) => (
          <button
            key={key}
            aria-pressed={key === view}
            onClick={() => {
              setParams(key ? { ver: key } : {}, { replace: true });
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <ChargeList charges={data.charges.filter(views[view][1])} names={names} />
      <p className="muted">
        El cobro de cada mes sale el primer día del siguiente. La factura se hace aparte, y acá se
        anota su número.
      </p>
      {without.length > 0 && (
        <section className="stack">
          <h2>Cuentas sin precio</h2>
          <p className="muted">No se les cobra nada hasta que les pongás uno.</p>
          <ul className="list">
            {without.map(({ id, name }) => (
              <li key={id}>
                <Link className="line" to={`/cuentas/${id}/precio`}>
                  <span className="grow">
                    <b>{name}</b>
                  </span>
                  <span className="act">Poner precio</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function ChargePage() {
  const { id } = useParams();
  const { data, error, reload } = useBilling();
  const [message, setMessage] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const charge = data?.charges.find((one) => one.id === id);
  if (!charge) {
    return (
      <>
        <Back to="/cobros" />
        <Waiting error={data ? 'Ese cobro ya no existe.' : error} onRetry={reload} />
      </>
    );
  }
  const { companyId, status, currency, invoice, payments, total, paid } = charge;
  const account = data?.accounts.find((one) => one.id === companyId);
  const at = `${billingPath}/charges/${charge.id}`;

  /** Tells what went wrong, for the form that shows it. */
  async function save(work: Promise<unknown>, done: string) {
    try {
      await work;
      setMessage(done);
      return undefined;
    } catch (problem) {
      return explainError(problem);
    } finally {
      await reload();
    }
  }

  return (
    <>
      <Back to="/cobros" />
      <h1>{account?.name}</h1>
      <div className="line">
        {status !== 'void' && <Sign size={38} {...signs[status]} />}
        <span className="grow">
          <b>{when(charge)}</b>
          <small>{capital(periodName(charge))}</small>
        </span>
      </div>
      <BillTable {...charge} />
      {charge.users.contractors > 0 && (
        <p className="muted">De los usuarios, {charge.users.contractors} son de contratistas.</p>
      )}
      <p role="status">{message}</p>
      <section className="part stack">
        <h2>Factura</h2>
        <Form
          key={invoice}
          action="Guardar el número"
          onSubmit={(data) =>
            save(send(at, { invoice: field(data, 'invoice') }, 'PUT'), 'Factura guardada.')
          }
        >
          <label>
            Número de factura
            <input name="invoice" defaultValue={invoice} maxLength={60} autoComplete="off" />
          </label>
        </Form>
      </section>
      <section className="part stack">
        <h2>Pagos</h2>
        <ul className="list">
          {payments.map((payment) => (
            <li className="line" key={payment.id}>
              <span className="grow">
                <b>{money(payment.amount, currency)}</b>
                <small>
                  {written(payment.paidOn)}, {methodNames[payment.method].toLowerCase()}
                </small>
              </span>
              <button
                className="link"
                aria-label={`Quitar el pago de ${money(payment.amount, currency)}`}
                onClick={() =>
                  void save(
                    send(`${billingPath}/payments/${payment.id}`, undefined, 'DELETE'),
                    'Pago quitado.',
                  ).then((problem) => {
                    if (problem) setMessage(problem);
                  })
                }
              >
                Quitar
              </button>
            </li>
          ))}
          {payments.length === 0 && <li className="line muted">Todavía no hay pagos.</li>}
        </ul>
        {isOwed(charge) && (
          <PaymentForm
            key={paid}
            owed={total - paid}
            currency={currency}
            onSubmit={(input) => save(send(`${at}/payments`, input), 'Pago anotado.')}
          />
        )}
      </section>
      {isOwed(charge) && paid === 0 && (
        <button
          className="link"
          onClick={() => {
            setCancelling(true);
          }}
        >
          Anular este cobro
        </button>
      )}
      {cancelling && (
        <Confirm
          question={`${account?.name ?? ''} deja de deber ${capital(periodName(charge))}. Queda en el historial como anulado, y no se puede volver a cobrar.`}
          action="Anular el cobro"
          onCancel={() => {
            setCancelling(false);
          }}
          onConfirm={async () => {
            setCancelling(false);
            const problem = await save(send(`${at}/cancel`, {}), 'Cobro anulado.');
            if (problem) setMessage(problem);
          }}
        />
      )}
    </>
  );
}

interface PaymentProps {
  owed: number;
  currency: Currency;
  onSubmit: (input: PaymentInput) => Promise<string | undefined>;
}

function PaymentForm({ owed, currency, onSubmit }: PaymentProps) {
  return (
    <Form
      action="Anotar el pago"
      onSubmit={(data) =>
        onSubmit(
          paymentInputSchema.parse({
            amount: Math.round(Number(field(data, 'amount')) * 100),
            paidOn: field(data, 'paidOn'),
            method: field(data, 'method'),
          }),
        )
      }
    >
      <div className="pair">
        <label>
          Monto ({currency === 'CRC' ? '₡' : '$'})
          <input
            name="amount"
            type="number"
            inputMode="decimal"
            min={0.01}
            max={owed / 100}
            step={0.01}
            defaultValue={owed / 100}
            required
          />
        </label>
        <label>
          Día del pago
          <input name="paidOn" type="date" max={today()} defaultValue={today()} required />
        </label>
      </div>
      <label>
        Cómo pagó
        <select name="method">
          {paymentInputSchema.shape.method.options.map((method) => (
            <option key={method} value={method}>
              {methodNames[method]}
            </option>
          ))}
        </select>
      </label>
    </Form>
  );
}

/** The price and what is owed, in the page of one account. */
export function AccountBilling({
  account,
  charges,
}: {
  account: Billing['accounts'][number];
  charges: Charge[];
}) {
  const { id, users, agreement } = account;
  const count = users.plant + users.contractors;
  const largest = agreement?.prices.tiers.at(-1)?.upTo ?? 0;
  return (
    <section className="part stack">
      <div className="row spread">
        <h2>Cobros</h2>
        <Link className="link" to={`/cuentas/${id}/precio`}>
          {agreement ? 'Cambiar el precio' : 'Poner precio'}
        </Link>
      </div>
      <p>
        {count} {count === 1 ? 'usuario activo' : 'usuarios activos'} este mes.
        {!agreement && ' Todavía no se le cobra.'}
      </p>
      {agreement && count > largest && (
        <p className="bad">
          Ya pasó los {largest} usuarios del último rango. Conviene negociar otro precio.
        </p>
      )}
      {charges.length > 0 && <ChargeList charges={charges.slice(0, 12)} />}
    </section>
  );
}

export function AgreementPage() {
  const { id } = useParams();
  const { data, error, reload } = useBilling();
  const account = data?.accounts.find((one) => one.id === id);
  return (
    <>
      <Back to={`/cuentas/${id ?? ''}`} />
      {data && account ? (
        <>
          <h1>Precio de {account.name}</h1>
          <p className="muted">
            Lo que negociaste con esta cuenta. Cuenta desde el próximo cobro; los que ya salieron no
            cambian.
          </p>
          <AgreementForm account={account} suggested={data.settings.prices} />
        </>
      ) : (
        <Waiting error={data ? 'Esa cuenta ya no existe.' : error} onRetry={reload} />
      )}
    </>
  );
}

export function PlatformSettings({ onSignOut }: { onSignOut: () => void }) {
  const { data, error, reload } = useBilling();
  return (
    <>
      <h1>Configuración</h1>
      {data ? (
        <>
          <section className="stack">
            <h2>Precios sugeridos</h2>
            <p className="muted">Cada cuenta nueva empieza con estos, y ahí se negocian.</p>
            <PriceSettings settings={data.settings} reload={reload} />
          </section>
          <section className="part stack">
            <h2>Tu empresa</h2>
            <p className="muted">
              Sale al pie de las páginas, en los términos y en los correos. Se cambia en el sistema,
              junto con los términos.
            </p>
            <p>
              <b>{operator.name}</b>
              <br />
              Cédula jurídica {operator.legalId}
              <br />
              {operator.email}
              <br />
              WhatsApp {operator.whatsapp}
            </p>
          </section>
          <section className="part stack">
            <h2>Súper administradores</h2>
            <p className="muted">Entran a todas las cuentas. Se nombran solo desde el servidor.</p>
            <ul className="list">
              {data.administrators.map(({ name, email }) => (
                <li className="line" key={email}>
                  <span className="grow">
                    <b>{name}</b>
                    <small className="address">{email}</small>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
      <button className="pill gray" onClick={onSignOut}>
        Cerrar sesión
      </button>
    </>
  );
}
