import {
  type Agreement,
  agreementSchema,
  type Billing,
  billingSettingsSchema,
  type BillLine,
  bill,
  type Currency,
  currencySchema,
  money,
  monthName,
  type Prices,
  type Users,
} from '@radarepp/schema';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { explainError, send } from './api.js';
import { addDays, today } from './dates.js';
import { field, Form } from './Form.js';

export const billingPath = '/administration/billing';

const currencyNames: Record<Currency, string> = { CRC: 'Colones', USD: 'Dólares' };

const conceptNames: Record<BillLine['concept'], (quantity: number) => string> = {
  users: (quantity) => `${quantity} ${quantity === 1 ? 'usuario activo' : 'usuarios activos'}`,
  guard: () => 'Revisión con portero y celular',
  station: (quantity) => `${quantity} ${quantity === 1 ? 'estación RADAR' : 'estaciones RADAR'}`,
};

interface BillProps {
  lines: BillLine[];
  total: number;
  currency: Currency;
}

/** What makes up a month, and what it adds up to. */
export function BillTable({ lines, total, currency }: BillProps) {
  return (
    <dl className="bill">
      {lines.map(({ concept, quantity, amount }) => (
        <div key={concept}>
          <dt>{conceptNames[concept](quantity)}</dt>
          <dd>{money(amount, currency)}</dd>
        </div>
      ))}
      <div className="total">
        <dt>Total, sin IVA</dt>
        <dd>{money(total, currency)}</dd>
      </div>
    </dl>
  );
}

/** As it is written, so half a number is not lost while typing. */
interface Draft {
  currency: Currency;
  tiers: { key: number; upTo: string; price: string }[];
  guard: string;
  station: string;
}

const text = (amount: number) => String(amount / 100);
const amountOf = (value: string) => Math.round(Number(value) * 100);

const draftOf = ({ currency, tiers, guard, station }: Prices): Draft => ({
  currency,
  tiers: tiers.map(({ upTo, price }, key) => ({ key, upTo: String(upTo), price: text(price) })),
  guard: text(guard),
  station: text(station),
});

const pricesOf = ({ currency, tiers, guard, station }: Draft): Prices => ({
  currency,
  tiers: tiers.map(({ upTo, price }) => ({ upTo: Number(upTo), price: amountOf(price) })),
  guard: amountOf(guard),
  station: amountOf(station),
});

const TIERS_WRONG = 'Cada rango tiene que llegar a más usuarios que el anterior.';

function PriceFields({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const { currency, tiers } = draft;
  const symbol = currency === 'CRC' ? '₡' : '$';
  const setTier = (key: number, change: Partial<Draft['tiers'][number]>) => {
    onChange({
      ...draft,
      tiers: tiers.map((tier) => (tier.key === key ? { ...tier, ...change } : tier)),
    });
  };
  const amount = (value: string, change: (value: string) => void) => (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      max={1_000_000_000}
      step={currency === 'CRC' ? 1 : 0.01}
      value={value}
      onChange={(event) => {
        change(event.target.value);
      }}
      required
    />
  );
  return (
    <>
      <label>
        Moneda
        <select
          value={currency}
          onChange={(event) => {
            onChange({ ...draft, currency: currencySchema.parse(event.target.value) });
          }}
        >
          {currencySchema.options.map((one) => (
            <option key={one} value={one}>
              {currencyNames[one]}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="tiers">
        <legend>Precio por mes, según los usuarios activos</legend>
        {tiers.map(({ key, upTo, price }, i) => (
          <div className="tier" key={key}>
            <label>
              <span>Hasta (usuarios)</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={100_000}
                value={upTo}
                onChange={(event) => {
                  setTier(key, { upTo: event.target.value });
                }}
                required
              />
            </label>
            <label>
              <span>Precio ({symbol})</span>
              {amount(price, (value) => {
                setTier(key, { price: value });
              })}
            </label>
            <button
              type="button"
              className="link"
              aria-label={`Quitar el rango ${i + 1}`}
              disabled={tiers.length === 1}
              onClick={() => {
                onChange({ ...draft, tiers: tiers.filter((tier) => tier.key !== key) });
              }}
            >
              Quitar
            </button>
          </div>
        ))}
        {tiers.length < 12 && (
          <button
            type="button"
            className="link"
            onClick={() => {
              const key = Math.max(...tiers.map((tier) => tier.key)) + 1;
              onChange({ ...draft, tiers: [...tiers, { key, upTo: '', price: '' }] });
            }}
          >
            Agregar un rango
          </button>
        )}
        <small>Con más usuarios que el último rango se cobra ese mismo precio.</small>
      </fieldset>
      <div className="pair">
        <label>
          Revisión con portero y celular ({symbol} por mes)
          {amount(draft.guard, (guard) => {
            onChange({ ...draft, guard });
          })}
        </label>
        <label>
          Cada estación RADAR ({symbol} por mes)
          {amount(draft.station, (station) => {
            onChange({ ...draft, station });
          })}
        </label>
      </div>
    </>
  );
}

interface SettingsProps {
  settings: Billing['settings'];
  reload: () => Promise<void>;
}

/** What a new account starts from. */
export function PriceSettings({ settings, reload }: SettingsProps) {
  const [draft, setDraft] = useState(() => draftOf(settings.prices));
  const [message, setMessage] = useState('');
  return (
    <>
      <Form
        action="Guardar"
        onSubmit={async (data) => {
          setMessage('');
          const input = billingSettingsSchema.safeParse({
            prices: pricesOf(draft),
            dueDays: Number(field(data, 'dueDays')),
            noticeDays: Number(field(data, 'noticeDays')),
          });
          if (!input.success) return TIERS_WRONG;
          try {
            await send(`${billingPath}/settings`, input.data, 'PUT');
            await reload();
            setMessage('Guardado. Las cuentas que ya tienen precio no cambian.');
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <PriceFields draft={draft} onChange={setDraft} />
        <div className="pair">
          <label>
            Días para pagar
            <input
              name="dueDays"
              type="number"
              min={1}
              max={60}
              defaultValue={settings.dueDays}
              required
            />
          </label>
          <label>
            Días antes para recordar el pago
            <input
              name="noticeDays"
              type="number"
              min={1}
              max={30}
              defaultValue={settings.noticeDays}
              required
            />
          </label>
        </div>
      </Form>
      <p role="status">{message}</p>
    </>
  );
}

interface AgreementProps {
  account: { id: string; users: Users; agreement: Agreement | null };
  suggested: Prices;
}

/** The price of one account. It starts from the suggested ones, and is negotiated here. */
export function AgreementForm({ account, suggested }: AgreementProps) {
  const { id, users, agreement } = account;
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => draftOf(agreement?.prices ?? suggested));
  const [guard, setGuard] = useState(agreement?.guard ?? false);
  const [stations, setStations] = useState(String(agreement?.stations ?? 0));
  const thisMonth = today().slice(0, 7);
  const [every, setEvery] = useState<Agreement['every']>(agreement?.every ?? 'month');
  const [startsOn, setStartsOn] = useState(agreement?.startsOn ?? thisMonth);
  const coming = [thisMonth];
  for (let i = 0; i < 12; i++) {
    coming.push(addDays(`${coming.at(-1) ?? ''}-01`, 31).slice(0, 7));
  }
  const months = [...new Set([agreement?.startsOn ?? thisMonth, ...coming])].sort();

  const read = (email = '') =>
    agreementSchema.safeParse({
      prices: pricesOf(draft),
      guard,
      stations: Number(stations),
      every,
      startsOn,
      email,
    });
  const { data: valid } = read();
  return (
    <Form
      action="Guardar el precio"
      onSubmit={async (data) => {
        const input = read(field(data, 'email'));
        if (!input.success) return TIERS_WRONG;
        try {
          await send(`${billingPath}/agreements/${id}`, input.data, 'PUT');
          await navigate(`/cuentas/${id}`);
          return undefined;
        } catch (problem) {
          return explainError(problem);
        }
      }}
    >
      <PriceFields draft={draft} onChange={setDraft} />
      <fieldset className="choices">
        <legend>Qué revisión paga</legend>
        <ul>
          <li>
            <label>
              <b>Portero con celular</b>
              <input
                type="checkbox"
                checked={guard}
                onChange={(event) => {
                  setGuard(event.target.checked);
                }}
              />
            </label>
          </li>
        </ul>
      </fieldset>
      <label>
        Estaciones RADAR
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={200}
          value={stations}
          onChange={(event) => {
            setStations(event.target.value);
          }}
          required
        />
        <small>Las que tiene instaladas. Se cobra cada una.</small>
      </label>
      <div className="pair">
        <label>
          Cada cuánto se cobra
          <select
            value={every}
            onChange={(event) => {
              setEvery(event.target.value === 'year' ? 'year' : 'month');
              // Its first month would leave out the ones since then, or charge them twice.
              setStartsOn(thisMonth);
            }}
          >
            <option value="month">Cada mes</option>
            <option value="year">Cada año</option>
          </select>
        </label>
        <label>
          Primer mes que se cobra
          <select
            value={startsOn}
            onChange={(event) => {
              setStartsOn(event.target.value);
            }}
          >
            {months.map((month) => (
              <option key={month} value={month}>
                {monthName(month)}
              </option>
            ))}
          </select>
          <small>
            El cobro sale el primer día del mes siguiente
            {every === 'year' && ', por los 12 meses y con los usuarios de ese primer mes'}.
          </small>
        </label>
      </div>
      <label>
        Correo para los avisos de cobro
        <input
          name="email"
          type="email"
          maxLength={200}
          defaultValue={agreement?.email}
          autoComplete="off"
        />
        <small>Si lo dejás vacío, les llegan a los administradores de salud ocupacional.</small>
      </label>
      {valid && (
        <section className="stack">
          <h2>{every === 'year' ? 'El año' : 'El mes'}, con los usuarios de hoy</h2>
          <BillTable {...bill(valid, users)} currency={draft.currency} />
        </section>
      )}
    </Form>
  );
}
