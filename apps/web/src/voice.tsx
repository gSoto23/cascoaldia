import { useEffect, useRef, useState } from 'react';
import { Icon } from './signs.js';

type State = 'loading' | 'playing' | 'ended' | 'blocked' | 'failed';

/** Reads each step out loud as it opens. Whoever silences it keeps it silent in the next ones. */
export function useVoice(src: string | undefined) {
  // Always the same one: a phone that let it play once lets it play again.
  const audio = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<State>('loading');
  const [silent, setSilent] = useState(false);

  function play(element: HTMLAudioElement) {
    element.play().catch((problem: unknown) => {
      const name = problem instanceof DOMException ? problem.name : '';
      // Going to another step before it starts also ends here.
      if (name !== 'AbortError') setState(name === 'NotAllowedError' ? 'blocked' : 'failed');
    });
  }

  useEffect(() => {
    if (!src || silent) return;
    const element = (audio.current ??= new Audio());
    element.onplaying = () => {
      setState('playing');
    };
    element.onended = () => {
      setState('ended');
    };
    element.src = src;
    play(element);
    // It would keep playing after leaving the page.
    return () => {
      element.pause();
      setState('loading');
    };
  }, [src, silent]);

  if (!src) return { silent, control: null };
  const element = audio.current;
  if (silent || state === 'playing' || state === 'ended') {
    const playing = !silent && state === 'playing';
    return {
      silent,
      control: (
        <button
          className="round voice"
          aria-label={playing ? 'Callar' : silent ? 'Escuchar' : 'Repetir'}
          onClick={() => {
            if (playing || silent) setSilent(playing);
            else if (element) play(element);
          }}
        >
          <Icon name={playing ? 'pause' : 'sound'} />
        </button>
      ),
    };
  }
  if (state === 'loading') return { silent, control: null };
  return {
    silent,
    control: (
      <button
        className="listen"
        onClick={() => {
          if (!element) return;
          // After a failure it does not ask for the file again by itself.
          if (state === 'failed') element.load();
          play(element);
        }}
      >
        <Icon name="sound" />
        {state === 'failed' ? 'Reintentar' : 'Escuchar'}
      </button>
    ),
  };
}
