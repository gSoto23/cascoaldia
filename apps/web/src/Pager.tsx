import { PAGE } from '@radarepp/schema';
import { Icon } from './signs.js';

interface Props {
  page: number;
  found: number;
  size?: number;
  onChange: (page: number) => void;
}

/** A long list goes by parts. A short one shows nothing here. */
export function Pager({ page, found, size = PAGE, onChange }: Props) {
  if (found <= size) return null;
  const go = (to: number) => () => {
    onChange(to);
    scrollTo({ top: 0 });
  };
  return (
    <nav className="pager" aria-label="Páginas">
      <button
        className="round"
        aria-label="Página anterior"
        disabled={page === 1}
        onClick={go(page - 1)}
      >
        <Icon name="back" />
      </button>
      <span role="status">
        {(page - 1) * size + 1} a {Math.min(page * size, found)} de {found}
      </span>
      <button
        className="round next"
        aria-label="Página siguiente"
        disabled={page * size >= found}
        onClick={go(page + 1)}
      >
        <Icon name="back" />
      </button>
    </nav>
  );
}
