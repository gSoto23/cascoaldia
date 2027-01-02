import decodeQR from 'qr/decode.js';
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';

/** Side of the square that is read. Enough for a badge at arm's length, and quick on any phone. */
const SIDE = 480;
const EVERY = 120;

interface CameraProps {
  onCode: (code: string) => void;
  /** For who also needs the whole picture. */
  picture?: RefObject<HTMLVideoElement | null>;
  /** If it could be opened, and when it stops. */
  onState?: (works: boolean) => void;
}

/** Reads the QR codes the camera sees, from the center of the picture. */
export function Camera({ onCode, picture, onState }: CameraProps) {
  const own = useRef<HTMLVideoElement>(null);
  const video = picture ?? own;
  /** From two meters, a face needs every point the camera has. */
  const width = picture ? 1920 : 1280;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const found = useEffectEvent(onCode);
  const tell = useEffectEvent((works: boolean) => {
    setFailed(!works);
    onState?.(works);
  });

  useEffect(() => {
    const screen = video.current;
    let timer = 0;
    let closed = false;
    let stream: MediaStream | undefined;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    const pen = canvas.getContext('2d', { willReadFrequently: true });

    const look = () => {
      if (closed) return;
      timer = window.setTimeout(look, EVERY);
      if (!screen || !pen || screen.readyState < screen.HAVE_CURRENT_DATA) return;
      const { videoWidth: width, videoHeight: height } = screen;
      const side = Math.min(width, height);
      pen.drawImage(screen, (width - side) / 2, (height - side) / 2, side, side, 0, 0, SIDE, SIDE);
      const code = read(pen.getImageData(0, 0, SIDE, SIDE));
      if (code) found(code);
    };

    async function start() {
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: width } },
        });
        if (closed) {
          for (const track of opened.getTracks()) track.stop();
          return;
        }
        stream = opened;
        // Another app took the camera, or the phone turned it off.
        opened.getVideoTracks()[0]?.addEventListener('ended', () => {
          tell(false);
        });
        if (screen) {
          screen.srcObject = opened;
          await screen.play();
        }
        tell(true);
        look();
      } catch {
        if (!closed) tell(false);
      }
    }
    void start();

    return () => {
      closed = true;
      window.clearTimeout(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
    };
  }, [attempt, video, width]);

  if (failed) {
    return (
      <div className="camera off" role="alert">
        <p>No se pudo abrir la cámara. Dale permiso en el navegador, o usá un lector USB.</p>
        <button
          className="pill main"
          onClick={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
        >
          Abrir la cámara
        </button>
      </div>
    );
  }
  return (
    <div className="camera">
      <video ref={video} muted playsInline aria-label="Cámara" />
    </div>
  );
}

function read(image: ImageData): string | undefined {
  try {
    return decodeQR(image);
  } catch {
    // Most of the time there is nothing to read.
    return undefined;
  }
}

/** A reader types much faster than a person. */
const PAUSE = 300;
const SHORTEST = 8;

/** A USB reader works as a keyboard: it types the code and presses Enter. */
export function useReader(onCode: (code: string) => void) {
  const found = useEffectEvent(onCode);
  useEffect(() => {
    let typed = '';
    let last = 0;
    const listen = (event: KeyboardEvent) => {
      if (event.timeStamp - last > PAUSE) typed = '';
      last = event.timeStamp;
      if (event.key === 'Enter' && typed.length >= SHORTEST) {
        // Otherwise it would also press the button that has the focus.
        event.preventDefault();
        event.stopPropagation();
        // What a reader set to English types on a Spanish keyboard.
        found(typed.replaceAll("'", '-').replaceAll('?', '_'));
        typed = '';
      } else if (event.key.length === 1) {
        typed += event.key;
      }
    };
    window.addEventListener('keydown', listen, true);
    return () => {
      window.removeEventListener('keydown', listen, true);
    };
  }, []);
}
