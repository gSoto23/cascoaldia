import { type PointerEvent, useEffect, useRef } from 'react';

interface Props {
  name: string;
  /** The drawing as a PNG in base64, or nothing when it was erased. */
  onChange: (signature: string | undefined) => void;
}

export function Signature({ name, onChange }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false);

  // Turning the phone changes the size, which also erases the drawing.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = element.getBoundingClientRect();
      element.width = width * devicePixelRatio;
      element.height = height * devicePixelRatio;
      if (drawn.current) onChange(undefined);
      drawn.current = false;
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [onChange]);

  function pen(event: PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext('2d');
    if (!context) return;
    const box = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    context.lineWidth = 3;
    context.lineCap = context.lineJoin = 'round';
    context.strokeStyle = '#0d1b2a';
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      context.beginPath();
      context.moveTo(x, y);
    } else if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      context.lineTo(x, y);
      context.stroke();
      drawn.current = true;
    }
  }

  function erase() {
    const element = canvas.current;
    element?.getContext('2d')?.reset();
    drawn.current = false;
    onChange(undefined);
  }

  return (
    <div className="card signature">
      <div className="row spread">
        <b>Firma de {name}</b>
        <button className="link" type="button" onClick={erase}>
          Borrar
        </button>
      </div>
      <canvas
        ref={canvas}
        aria-label="Espacio para firmar"
        onPointerDown={pen}
        onPointerMove={pen}
        onPointerUp={(event) => {
          if (drawn.current) onChange(event.currentTarget.toDataURL('image/png').split(',')[1]);
        }}
      />
    </div>
  );
}
