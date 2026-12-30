import {
  type Me,
  type Order,
  ORDER_DAYS,
  type OrderInput,
  orderSchema,
  type Orders as Data,
  type ReplacementReason,
  ordersSchema,
  listedSizes,
} from '@radarepp/schema';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useWarehouse } from './Account.js';
import { Banner } from './Banner.js';
import { explainError, send, useData } from './api.js';
import { Confirm } from './Confirm.js';
import { written } from './dates.js';
import { Form } from './Form.js';
import { Photo } from './Photo.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';
import { Icon, Sign } from './signs.js';

type Days = OrderInput['days'];

const people = (count: number) => `${count} ${count === 1 ? 'persona' : 'personas'}`;

/** What the plant has to buy, and what was already ordered. */
export function Orders() {
  const warehouse = useWarehouse();
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get('dias') ?? 30);
  const days = ORDER_DAYS.find((one) => one === asked) ?? 30;
  const { data, error, reload } = useData(ordersSchema, `/orders?days=${days}`);
  const pending = data?.needs.filter(({ sizes }) => added(sizes, 'needed') > 0).length ?? 0;

  return (
    <Shell wide>
      <Banner title="Pedidos" drawing="orders" back={warehouse ? undefined : '/personal'}>
        {data &&
          (pending > 0
            ? `${pending} ${pending === 1 ? 'tipo' : 'tipos'} por pedir`
            : 'Nada por pedir')}
      </Banner>
      {data ? (
        <div className="with-aside">
          <section>
            <Replacements asked={data.replacements} onChange={reload} />
            <h2>Qué hace falta</h2>
            <p className="muted">
              Lo que no tiene tu gente, y lo que se le vence en ese tiempo. Podés cambiar las
              cantidades.
            </p>
            <div className="chips" role="group" aria-label="Hasta cuándo">
              {ORDER_DAYS.map((one) => (
                <button
                  key={one}
                  aria-pressed={one === days}
                  onClick={() => {
                    setParams({ dias: String(one) }, { replace: true });
                  }}
                >
                  {one === 0 ? 'Hoy' : `${one} días`}
                </button>
              ))}
            </div>
            <Needs needs={data.needs} days={days} />
            <Unsized people={data.unsized} />
          </section>
          <aside>
            <h2>Pedidos hechos</h2>
            <ul className="list">
              {data.orders.map((order) => (
                <li key={order.id}>
                  <Link className="line" to={`/pedidos/${order.id}`}>
                    <span className="grow">
                      <b>{written(order.orderedOn)}</b>
                      <small>
                        {byName(order)
                          .map(({ name, total }) => `${name}: ${total}`)
                          .join(', ')}
                      </small>
                      {order.cancelled && <small className="bad">No se hizo</small>}
                    </span>
                    <span className="next">
                      <Icon name="back" size={20} />
                    </span>
                  </Link>
                </li>
              ))}
              {data.orders.length === 0 && <li className="line">Todavía no hay pedidos.</li>}
            </ul>
          </aside>
        </div>
      ) : (
        <Waiting error={error} onRetry={reload} />
      )}
    </Shell>
  );
}

const reasons: Record<ReplacementReason, string> = {
  worn: 'Se gastó',
  broken: 'Se dañó',
  lost: 'Se perdió',
  size: 'No le queda bien',
};

interface ReplacementsProps {
  asked: Data['replacements'];
  onChange: () => Promise<void>;
}

/** What workers asked for from their phone. Handing it out closes it. */
function Replacements({ asked, onChange }: ReplacementsProps) {
  const [refusing, setRefusing] = useState('');
  const [message, setMessage] = useState('');
  if (asked.length === 0) return null;

  return (
    <div className="asked">
      <h2>Piden reemplazo</h2>
      <p className="muted">Si lo tenés, entregalo. Si no, ya está sumado en lo que hace falta.</p>
      <ul className="list">
        {asked.map(({ id, person, equipment, reason, askedOn, ordered }) => (
          <li key={id}>
            <div className="line need">
              <Photo person={person} size={46} />
              <span className="grow">
                <b>{person.name}</b>
                <small>
                  {equipment.name}. {reasons[reason]}. {written(askedOn)}
                </small>
                {ordered && <small>Ya está pedido</small>}
              </span>
              <span className="answers-row">
                <Link
                  className="pill main small"
                  to={`/entregar/${person.id}?equipo=${equipment.id}`}
                  aria-label={`Entregar ${equipment.name} a ${person.name}`}
                >
                  Entregar
                </Link>
                <button
                  className="pill gray small"
                  aria-label={`No aprobar: ${equipment.name} de ${person.name}`}
                  onClick={() => {
                    setRefusing(id);
                  }}
                >
                  No aprobar
                </button>
              </span>
            </div>
            {refusing === id && (
              <Confirm
                question={`${person.name} va a ver en su perfil que no se aprobó. Puede pedirlo otra vez.`}
                action="No aprobar el cambio"
                onCancel={() => {
                  setRefusing('');
                }}
                onConfirm={async () => {
                  setRefusing('');
                  try {
                    await send(`/orders/replacements/${id}/refuse`, {});
                    setMessage('');
                    await onChange();
                  } catch (problem) {
                    setMessage(explainError(problem));
                  }
                }}
              />
            )}
          </li>
        ))}
      </ul>
      <p role="status">{message}</p>
    </div>
  );
}

type Need = Data['needs'][number];

const added = (sizes: Need['sizes'], what: 'needed' | 'ordered') =>
  sizes.reduce((sum, one) => sum + one[what], 0);

/** Nothing else to order, unless someone wants more. */
const isCovered = ({ sizes }: Need) => added(sizes, 'needed') === 0 && added(sizes, 'ordered') > 0;

function Needs({ needs, days }: { needs: Data['needs']; days: Days }) {
  const navigate = useNavigate();
  // Trying again after losing the answer sends the same one.
  const [id] = useState(() => crypto.randomUUID());
  const covered = needs.filter(isCovered);
  const pending = needs.filter((one) => !isCovered(one));

  async function order(data: FormData) {
    const items = needs.flatMap(({ equipmentId, sizes }) =>
      sizes.flatMap(({ size }) => {
        const quantity = Number(data.get(`${equipmentId} ${size}`));
        return quantity > 0 ? [{ equipmentId, size, quantity }] : [];
      }),
    );
    if (items.length === 0) return 'Poné al menos una cantidad.';
    try {
      await send('/orders', { id, days, items } satisfies OrderInput);
      await navigate(`/pedidos/${id}`);
      return undefined;
    } catch (problem) {
      return explainError(problem);
    }
  }

  if (pending.length > 0) {
    return (
      <Form action="Hacer el pedido" onSubmit={order}>
        <NeedList needs={pending} days={days} />
        {covered.length > 0 && (
          <details>
            <summary>Ya está pedido: {kindsOf(covered.length)}</summary>
            <NeedList needs={covered} days={days} />
          </details>
        )}
      </Form>
    );
  }
  return (
    <>
      <p className="line">
        <Sign tone="go" show="check" size={46} />
        <b className="grow">{allCovered(covered, days)}</b>
      </p>
      {covered.length > 0 && (
        <details>
          <summary>Pedir más de lo mismo</summary>
          <Form action="Hacer el pedido" onSubmit={order}>
            <NeedList needs={covered} days={days} />
          </Form>
        </details>
      )}
    </>
  );
}

const kindsOf = (count: number) => `${count} ${count === 1 ? 'tipo de equipo' : 'tipos de equipo'}`;

function allCovered(covered: Need[], days: Days) {
  if (covered.some(({ unsized }) => unsized > 0)) {
    return 'Ya está pedido, menos lo de quien no tiene su talla.';
  }
  if (covered.length > 0) return 'Todo lo que hace falta ya está pedido.';
  return days === 0
    ? 'A nadie le falta equipo hoy.'
    : `Nada se vence en los próximos ${days} días.`;
}

function NeedList({ needs, days }: { needs: Need[]; days: Days }) {
  return (
    <ul className="list">
      {needs.map(({ equipmentId, name, picture, sized, unsized, sizes }) => {
        const needed = added(sizes, 'needed');
        const ordered = added(sizes, 'ordered');
        return (
          <li key={equipmentId} className="line need">
            <Sign tone="do" show={picture} size={46} />
            <span className="grow">
              <b>{name}</b>
              <small>
                {needed > 0 && people(needed)}
                {needed > 0 && ordered > 0 && '. '}
                {ordered > 0 && `Ya pedido para ${people(ordered)}`}
              </small>
              {unsized > 0 && <small className="bad">Falta la talla de {people(unsized)}</small>}
            </span>
            <span className="sizes">
              {/* Without the size, there is nothing to order. */}
              {sizes
                .filter((one) => one.size || !sized)
                .map((one) => (
                  <label key={one.size}>
                    {one.size && <span aria-hidden="true">{one.size}</span>}
                    <input
                      // Another number of days starts from its own quantities.
                      key={`${days} ${one.needed}`}
                      name={`${equipmentId} ${one.size}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={9999}
                      defaultValue={one.needed}
                      aria-label={one.size ? `${name}, talla ${one.size}` : name}
                    />
                  </label>
                ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const FIRST = 10;

/** They are not in the order until someone writes their size. */
function Unsized({ people: list }: { people: Data['unsized'] }) {
  const warehouse = useWarehouse();
  const [all, setAll] = useState(false);
  if (list.length === 0) return null;
  return (
    <section className="unsized" aria-label="Falta la talla">
      <h2>Falta la talla</h2>
      <p className="muted">
        No están sumados en el pedido. Cada quien también la puede poner en su perfil.
      </p>
      <ul className="list">
        {(all ? list : list.slice(0, FIRST)).map(({ id, name, kinds }) => (
          <li key={id} className="line">
            <span className="grow">
              <b>{name}</b>
              <small className="capital">{listedSizes(kinds)}</small>
            </span>
            {!warehouse && (
              <Link
                className="pill gray small"
                to={`/personal/${id}/editar`}
                aria-label={`Poner la talla de ${name}`}
              >
                Poner la talla
              </Link>
            )}
          </li>
        ))}
      </ul>
      {!all && list.length > FIRST && (
        <button
          className="link"
          onClick={() => {
            setAll(true);
          }}
        >
          Ver las {list.length} personas
        </button>
      )}
    </section>
  );
}

/** One line for each thing, with its sizes. */
function byName({ items }: Order) {
  return [...Map.groupBy(items, (item) => item.name)].map(([name, group]) => ({
    name,
    total: group.reduce((sum, item) => sum + item.quantity, 0),
    sizes: group
      .filter((item) => item.size)
      .map((item) => `${item.size}: ${item.quantity}`)
      .join(', '),
  }));
}

/** The order ready to copy or to send, as whoever sells it reads it. */
export function OrderPage({ me }: { me: Me }) {
  const { id = '' } = useParams();
  const { data: order, error, reload } = useData(orderSchema, `/orders/${id}`);
  const [message, setMessage] = useState('');
  const [asking, setAsking] = useState(false);

  if (!order) {
    return (
      <Shell>
        <Back to="/pedidos" />
        <Waiting error={error} onRetry={reload} />
      </Shell>
    );
  }
  const lines = byName(order);
  const subject = `Pedido de equipo de protección, ${me.company.name}`;
  const text = [
    subject,
    written(order.orderedOn),
    '',
    ...lines.map(({ name, total, sizes }) => `- ${name}: ${total}${sizes && ` (${sizes})`}`),
    '',
    order.orderedBy,
  ].join('\n');

  return (
    <FormPage
      back="/pedidos"
      title={`Pedido del ${written(order.orderedOn)}`}
      hint={
        order.cancelled
          ? 'No se hizo. Lo que hace falta volvió a la lista.'
          : `Lo hizo ${order.orderedBy}. Mandáselo a quien te vende el equipo.`
      }
    >
      <ul className="list">
        {lines.map(({ name, total, sizes }) => (
          <li key={name} className="line">
            <span className="grow">
              <b>{name}</b>
              {sizes && <small>Tallas {sizes}</small>}
            </span>
            <b>{total}</b>
          </li>
        ))}
      </ul>
      {!order.cancelled && (
        <>
          <div className="actions">
            <button
              className="pill main"
              onClick={() => {
                navigator.clipboard.writeText(text).then(
                  () => {
                    setMessage('Copiado. Pegalo en un correo o un mensaje.');
                  },
                  () => {
                    setMessage('No se pudo copiar. Mandalo por correo.');
                  },
                );
              }}
            >
              Copiar el pedido
            </button>
            {'share' in navigator && (
              <button
                className="pill gray"
                onClick={() => {
                  // Closing the list of apps is not a problem to report.
                  navigator.share({ text }).catch(() => undefined);
                }}
              >
                Compartirlo
              </button>
            )}
            <a
              className="pill gray"
              href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
            >
              Mandarlo por correo
            </a>
          </div>
          <p role="status">{message}</p>
          <button
            className="link"
            onClick={() => {
              setAsking(true);
            }}
          >
            Este pedido no se hizo
          </button>
          {asking && (
            <Confirm
              question="Lo que hace falta vuelve a la lista. El pedido queda guardado como no hecho."
              action="Devolverlo a la lista"
              onCancel={() => {
                setAsking(false);
              }}
              onConfirm={async () => {
                setAsking(false);
                try {
                  await send(`/orders/${id}/cancel`, {});
                  await reload();
                } catch (problem) {
                  setMessage(explainError(problem));
                }
              }}
            />
          )}
        </>
      )}
    </FormPage>
  );
}
