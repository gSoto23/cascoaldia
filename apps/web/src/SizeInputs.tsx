import { type SizeKind, sizeNames, type Sizes, sizesSchema } from '@radarepp/schema';
import { field } from './Form.js';

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => String(from + index));

const letters = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

/** Suggestions, so everyone writes them the same way. Any other can be written. */
const usual: Record<SizeKind, string[]> = {
  clothes: letters,
  trousers: range(26, 46),
  shoes: range(34, 47),
  gloves: letters,
  respirator: ['S', 'M', 'L'],
};

interface Props {
  kinds: SizeKind[];
  sizes: Sizes;
  hint: string;
  required?: boolean;
}

export function SizeInputs({ kinds, sizes, hint, required }: Props) {
  if (kinds.length === 0) return null;
  return (
    <fieldset>
      <legend>Tallas</legend>
      <small>{hint}</small>
      <div className="size-inputs">
        {kinds.map((kind) => (
          <label key={kind}>
            <span className="capital">{sizeNames[kind]}</span>
            <input
              name={`size-${kind}`}
              list={`sizes-${kind}`}
              defaultValue={sizes[kind]}
              maxLength={10}
              autoComplete="off"
              autoCapitalize="characters"
              aria-label={`Talla de ${sizeNames[kind]}`}
              required={required}
            />
            <datalist id={`sizes-${kind}`}>
              {usual[kind].map((size) => (
                <option key={size} value={size} />
              ))}
            </datalist>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The ones on the screen. Empty is one nobody knows yet. */
export const sizesOf = (data: FormData, kinds: SizeKind[]): Sizes =>
  sizesSchema.parse(
    Object.fromEntries(
      kinds.flatMap((kind) => {
        const size = field(data, `size-${kind}`).trim();
        return size ? [[kind, size]] : [];
      }),
    ),
  );
