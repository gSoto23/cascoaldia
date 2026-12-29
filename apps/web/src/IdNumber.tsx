import { idNumberSchema, writtenIdNumber } from '@radarepp/schema';

/** To search with dashes or without them. */
export const idNumberText = (id: string | null) => (id ? `${id} ${writtenIdNumber(id)}` : '');

export function IdNumberInput({
  defaultValue,
  onChange,
}: {
  defaultValue?: string | null | undefined;
  onChange?: (written: string) => void;
}) {
  return (
    <label>
      Cédula
      <input
        name="idNumber"
        inputMode="numeric"
        autoComplete="off"
        maxLength={20}
        pattern="[0-9 \-]{9,20}"
        defaultValue={defaultValue ? writtenIdNumber(defaultValue) : ''}
        aria-describedby="id-number-help"
        onChange={(event) => {
          const { value } = event.target;
          const valid = idNumberSchema.safeParse(value).success;
          event.target.setCustomValidity(valid ? '' : 'Son 9 números, o hasta 12 si es DIMEX.');
          onChange?.(value);
        }}
        required
      />
      <small id="id-number-help">Con guiones o sin ellos. También sirve el DIMEX.</small>
    </label>
  );
}
