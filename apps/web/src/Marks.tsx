import { type Mark, MARKED, type QueuedPicture, trainingQueueSchema } from '@radarepp/schema';
import { type PointerEvent, useState } from 'react';
import { ApiError, explainError, send, useData } from './api.js';
import { Banner } from './Banner.js';
import { Confirm } from './Confirm.js';
import { moment } from './dates.js';
import { Waiting } from './Shell.js';

const path = '/administration/training';

const names: Record<Mark['item'], string> = {
  helmet: 'Casco',
  goggles: 'Lentes',
  vest: 'Chaleco',
  gloves: 'Guantes',
  boots: 'Botas',
};
const nameOf = ({ item, worn }: Pick<Mark, 'item' | 'worn'>) =>
  worn ? names[item] : `Sin ${names[item].toLowerCase()}`;

const reasons: Record<QueuedPicture['why'], string> = {
  doubt: 'El modelo dudó',
  missed: 'El modelo no vio algo que sí traía',
  wrong: 'El modelo vio algo que no traía',
};

/** A touch without moving is not a box. */
const SMALL = 0.01;

/** What the station doubted, one by one, so a person says what each picture shows. */
export function Marks() {
  const { data, error, reload } = useData(trainingQueueSchema, path);
  /** Since the last time it was asked: the ones that are ready, and the ones that were erased. */
  const [ready, setReady] = useState<Record<string, Mark[]>>({});
  const [gone, setGone] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const [message, setMessage] = useState('');
  if (!data) return <Waiting error={error} onRetry={reload} />;

  const pictures = data.pictures.filter(({ id }) => !gone.includes(id));
  const picture = pictures[at];
  const done = Object.keys(ready).length;
  const marked = data.marked + done;

  /** To that one, or to the next turn. The ones that were skipped come back. */
  async function go(to: number, last: number) {
    if (to < last) {
      setAt(to);
      return;
    }
    await reload();
    setReady({});
    setGone([]);
    setAt(0);
  }

  return (
    <>
      <Banner
        title="Fotos"
        drawing="people"
        action={
          marked > 0 && (
            <a className="pill small" href={`/api${path}/file`}>
              Descargar para entrenar
            </a>
          )
        }
      >
        De las estaciones: {data.waiting - done - gone.length} por marcar, {marked}{' '}
        {marked === 1 ? 'lista' : 'listas'}
      </Banner>
      {picture ? (
        <OnePicture
          key={picture.id}
          picture={picture}
          first={ready[picture.id] ?? []}
          onBack={
            at > 0
              ? () => {
                  setMessage('');
                  setAt(at - 1);
                }
              : undefined
          }
          onSkip={() => {
            setMessage('');
            return go(at + 1, pictures.length);
          }}
          onMarked={(marks) => {
            setMessage('Guardada.');
            setReady({ ...ready, [picture.id]: marks });
            return go(at + 1, pictures.length);
          }}
          onGone={(why) => {
            setMessage(why);
            setGone([...gone, picture.id]);
            setReady(Object.fromEntries(Object.entries(ready).filter(([id]) => id !== picture.id)));
            return go(at, pictures.length - 1);
          }}
        />
      ) : (
        <p>No hay fotos por marcar. Llegan de las plantas que lo encendieron en su estación.</p>
      )}
      <p role="status">{message}</p>
    </>
  );
}

interface OnePictureProps {
  picture: QueuedPicture;
  /** What was already marked in this turn. */
  first: Mark[];
  onBack: (() => void) | undefined;
  onSkip: () => Promise<void>;
  onMarked: (marks: Mark[]) => Promise<void>;
  onGone: (why: string) => Promise<void>;
}

type Tool = Pick<Mark, 'item' | 'worn'>;

function OnePicture({ picture, first, onBack, onSkip, onMarked, onGone }: OnePictureProps) {
  const address = `${path}/${picture.companyId}/${picture.id}`;
  const [marks, setMarks] = useState(first);
  const [tool, setTool] = useState<Tool>({ item: 'helmet', worn: true });
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function run(work: () => Promise<unknown>, then: () => Promise<void>) {
    setBusy(true);
    setProblem('');
    try {
      await work();
    } catch (error) {
      setBusy(false);
      // Its time ended, or the person took the permission back.
      if (error instanceof ApiError && error.status === 404) {
        await onGone('Esa foto ya se había borrado.');
      } else setProblem(explainError(error));
      return;
    }
    await then();
  }

  return (
    <div className="marking">
      <Canvas
        source={`/api${address}`}
        marks={marks}
        onDraw={(box) => {
          setMarks([...marks, { ...tool, box }]);
        }}
      />
      <div className="stack">
        <p>
          <b>{reasons[picture.why]}</b>
          <small>
            Vio: {picture.saw.map((item) => names[item].toLowerCase()).join(', ') || 'nada'}.{' '}
            {picture.company}, {moment(picture.takenAt)}
          </small>
        </p>
        <p>
          Escogé qué es y dibujá un cuadro encima, arrastrando sobre la foto. Marcá todo lo que se
          vea: un guante en cada mano son dos cuadros. Si falta algo, el cuadro va donde debería ir.
        </p>
        <ul className="tools">
          {MARKED.map((item) => (
            <li key={item} className="chips">
              {[true, false].map((worn) => (
                <button
                  key={String(worn)}
                  className={worn ? 'worn' : 'without'}
                  aria-pressed={tool.item === item && tool.worn === worn}
                  onClick={() => {
                    setTool({ item, worn });
                  }}
                >
                  {nameOf({ item, worn })}
                </button>
              ))}
            </li>
          ))}
        </ul>
        {marks.length > 0 && (
          <ul className="list" aria-label="Marcas de esta foto">
            {marks.map((mark, i) => (
              <li key={`${i}-${mark.box.join()}`} className="line">
                <span className="grow">{nameOf(mark)}</span>
                <button
                  className="link"
                  aria-label={`Quitar: ${nameOf(mark)}`}
                  onClick={() => {
                    setMarks(marks.filter((one) => one !== mark));
                  }}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
        {problem && <p role="alert">{problem}</p>}
        <button
          className="pill main"
          disabled={busy || marks.length === 0}
          onClick={() =>
            void run(
              () => send(address, { marks }, 'PUT'),
              () => onMarked(marks),
            )
          }
        >
          Guardar y seguir
        </button>
        {asking ? (
          <Confirm
            question="La foto se borra y no se puede recuperar. Hacelo si sale otra persona, está borrosa o no se ve el equipo."
            action="Descartar la foto"
            onCancel={() => {
              setAsking(false);
            }}
            onConfirm={() =>
              run(
                () => send(address, undefined, 'DELETE'),
                () => onGone('Foto descartada y borrada.'),
              )
            }
          />
        ) : (
          <div className="row spread">
            {onBack && (
              <button className="link" onClick={onBack} disabled={busy}>
                Anterior
              </button>
            )}
            <button className="link" onClick={() => void onSkip()} disabled={busy}>
              Dejar para después
            </button>
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setAsking(true);
              }}
            >
              Descartar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type Point = [number, number];

const boxOf = ([ax, ay]: Point, [bx, by]: Point): Mark['box'] => [
  Math.min(ax, bx),
  Math.min(ay, by),
  Math.abs(ax - bx),
  Math.abs(ay - by),
];

const percent = (part: number) => `${part * 100}%`;
const placeOf = ([left, top, width, height]: Mark['box']) => ({
  left: percent(left),
  top: percent(top),
  width: percent(width),
  height: percent(height),
});

interface CanvasProps {
  source: string;
  marks: Mark[];
  onDraw: (box: Mark['box']) => void;
}

/** The picture, with a box over each thing. Dragging draws another. */
function Canvas({ source, marks, onDraw }: CanvasProps) {
  const [line, setLine] = useState<[Point, Point]>();
  const [failed, setFailed] = useState(false);

  /** Where it is, as a part of the picture, and never outside. */
  function pointOf({ currentTarget, clientX, clientY }: PointerEvent): Point {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    const inside = (part: number) => Math.min(1, Math.max(0, part));
    return [inside((clientX - left) / width), inside((clientY - top) / height)];
  }

  if (failed) return <p role="alert">No se pudo abrir la foto. Dejala para después.</p>;
  return (
    <div
      className="canvas"
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const point = pointOf(event);
        setLine([point, point]);
      }}
      onPointerMove={(event) => {
        if (line) setLine([line[0], pointOf(event)]);
      }}
      onPointerUp={(event) => {
        if (!line) return;
        const box = boxOf(line[0], pointOf(event));
        setLine(undefined);
        if (box[2] >= SMALL && box[3] >= SMALL) onDraw(box);
      }}
      onPointerCancel={() => {
        setLine(undefined);
      }}
    >
      <img
        src={source}
        alt="Foto de la estación por marcar"
        draggable={false}
        onError={() => {
          setFailed(true);
        }}
      />
      {marks.map((mark, i) => (
        <span
          key={`${i}-${mark.box.join()}`}
          className={mark.worn ? 'worn' : 'without'}
          style={placeOf(mark.box)}
        >
          <b>{nameOf(mark)}</b>
        </span>
      ))}
      {line && <span style={placeOf(boxOf(...line))} />}
    </div>
  );
}
