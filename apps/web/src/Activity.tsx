import type { Activity as Content } from '@radarepp/schema';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ChemicalSign } from './scenes/chemicals.js';
import { Sign } from './signs.js';

type Of<Kind extends Content['kind']> = Extract<Content, { kind: Kind }>;

interface Props<Kind extends Content['kind'] = Content['kind']> {
  activity: Of<Kind>;
  /** The explanation of what they just did, to read it out loud. */
  onSay: (text: string) => void;
  onDone: () => void;
}

/** Something to do in a lesson. A mistake explains why, and they try again. */
export function Activity({ activity, ...props }: Props) {
  if (activity.kind === 'choose') return <Choose activity={activity} {...props} />;
  if (activity.kind === 'sort') return <Sort activity={activity} {...props} />;
  if (activity.kind === 'order') return <Order activity={activity} {...props} />;
  return null;
}

function Answer({ right, children }: { right: boolean; children: ReactNode }) {
  const line = useRef<HTMLParagraphElement>(null);
  // On a phone it may be under the edge of the screen.
  useEffect(() => {
    line.current?.scrollIntoView({ block: 'nearest' });
  }, [children]);
  return (
    <p ref={line} className={`row answer ${right ? 'right' : 'wrong'}`} role="status">
      {right ? (
        <Sign tone="go" show="check" size={38} label="Bien" />
      ) : (
        <Sign tone="stop" show="cross" size={40} label="No" />
      )}
      {children}
    </p>
  );
}

function Choose({ activity, onSay, onDone }: Props<'choose'>) {
  const [tried, setTried] = useState<number[]>([]);
  const last = activity.options[tried.at(-1) ?? -1];
  const solved = Boolean(last?.right);
  return (
    <div className="activity" role="group" aria-label={activity.ask}>
      <p className="ask">{activity.ask}</p>
      {activity.options.map((option, i) => (
        <button
          key={option.text}
          className={`choice ${tried.includes(i) ? (option.right ? 'right' : 'wrong') : ''}`}
          disabled={solved || tried.includes(i)}
          onClick={() => {
            setTried([...tried, i]);
            onSay(option.then);
            if (option.right) onDone();
          }}
        >
          {option.text}
        </button>
      ))}
      {last && <Answer right={last.right}>{last.then}</Answer>}
    </div>
  );
}

function Sort({ activity, onSay, onDone }: Props<'sort'>) {
  const { groups, items } = activity;
  // What was wrong comes back at the end.
  const [queue, setQueue] = useState(() => items.map((_, i) => i));
  const [answer, setAnswer] = useState<{ right: boolean; item: number }>();
  const current = items[queue[0] ?? -1];
  const said = answer && items[answer.item];
  return (
    <div className="activity" role="group" aria-label={activity.ask}>
      <p className="ask">{activity.ask}</p>
      {current && (
        <>
          <p className="card-item" key={current.text}>
            {current.symbol && <ChemicalSign symbol={current.symbol} size={110} />}
            {current.text}
          </p>
          <div className="groups">
            {groups.map((group, i) => (
              <button
                key={group}
                className="choice"
                onClick={() => {
                  const [item = 0, ...rest] = queue;
                  const right = current.group === i;
                  setAnswer({ right, item });
                  setQueue(right ? rest : [...rest, item]);
                  onSay(current.then);
                  if (right && rest.length === 0) onDone();
                }}
              >
                {group}
              </button>
            ))}
          </div>
        </>
      )}
      {answer && said && (
        <Answer right={answer.right}>
          <span>
            <b>
              {said.text}: {groups[said.group]}.
            </b>{' '}
            {said.then}
          </span>
        </Answer>
      )}
      <p className="muted">
        {items.length - queue.length} de {items.length}
      </p>
    </div>
  );
}

/** Mixed the same way every time, and never in the right order. */
const mixed = (steps: string[]) => {
  const odd = steps.filter((_, i) => i % 2 === 1);
  const even = steps.filter((_, i) => i % 2 === 0);
  return [...odd, ...even.reverse()];
};

function Order({ activity, onSay, onDone }: Props<'order'>) {
  const { steps } = activity;
  const [placed, setPlaced] = useState(0);
  const [missed, setMissed] = useState<string>();
  const solved = placed === steps.length;
  return (
    <div className="activity" role="group" aria-label={activity.ask}>
      <p className="ask">{activity.ask}</p>
      {placed > 0 && (
        <ol className="placed">
          {steps.slice(0, placed).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {mixed(steps)
        .filter((step) => steps.indexOf(step) >= placed)
        .map((step) => (
          <button
            key={step}
            className={`choice ${step === missed ? 'wrong' : ''}`}
            onClick={() => {
              if (step !== steps[placed]) {
                setMissed(step);
                return;
              }
              setMissed(undefined);
              setPlaced(placed + 1);
              if (placed + 1 < steps.length) return;
              onSay(activity.then);
              onDone();
            }}
          >
            {step}
          </button>
        ))}
      {missed && <Answer right={false}>Todavía no. Hay algo que va antes.</Answer>}
      {solved && <Answer right>{activity.then}</Answer>}
    </div>
  );
}

/** Touches after which the drawing helps. */
const MISSES = 3;

/** The state of a drawing to touch. It is used in two places: over the drawing, and under it. */
export function useFinding({ activity, onSay, onDone }: Partial<Props>) {
  const [found, setFound] = useState<number[]>([]);
  const [misses, setMisses] = useState(0);
  if (activity?.kind !== 'find') return { over: undefined, under: null };
  const { spots, marked } = activity;
  const last = spots[found.at(-1) ?? -1];
  const next = spots.findIndex((_, i) => !found.includes(i));

  function touch(i: number) {
    if (found.includes(i)) return;
    setMisses(0);
    setFound([...found, i]);
    onSay?.(spots[i]?.then ?? '');
    if (found.length + 1 === spots.length) onDone?.();
  }

  return {
    over: (
      <svg className="spots" viewBox="0 -50 400 350">
        <rect
          x="-900"
          y="-600"
          width="2200"
          height="1800"
          fill="transparent"
          onClick={() => {
            setMisses(misses + 1);
          }}
        />
        {spots.map(({ x, y, size, name }, i) => {
          const seen = found.includes(i);
          const helped = !seen && (marked || (misses >= MISSES && i === next));
          return (
            <g
              key={name}
              role="button"
              tabIndex={0}
              aria-label={name}
              aria-pressed={seen}
              className={`spot ${seen ? 'found' : helped ? 'helped' : ''}`}
              transform={`translate(${x} ${y})`}
              onClick={() => {
                touch(i);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') touch(i);
              }}
            >
              <circle r={size} />
              {seen && (
                <g transform={`translate(${size * 0.7} ${-size * 0.7})`}>
                  <circle r="13" />
                  <path d="M-6 0l4 5 8-9" />
                </g>
              )}
            </g>
          );
        })}
      </svg>
    ),
    under: (
      <div className="activity">
        <p className="ask">{activity.ask}</p>
        {last ? (
          <Answer right>
            <span>
              <b>{last.name}.</b> {last.then}
            </span>
          </Answer>
        ) : (
          misses > 0 && <p className="muted">Ahí no. Seguí buscando en el dibujo.</p>
        )}
        <p className="muted">
          {found.length} de {spots.length}
        </p>
      </div>
    ),
  };
}
