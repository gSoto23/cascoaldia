import { type Emergency, emergencySchema, writtenPhone } from '@radarepp/schema';

interface Props {
  emergency: Emergency | null | undefined;
  required?: boolean;
}

/** Who to call if something happens to them. */
export function EmergencyInputs({ emergency, required }: Props) {
  return (
    <fieldset>
      <legend>Contacto de emergencia</legend>
      <div className="pair">
        <label>
          Nombre del contacto
          <input
            name="emergencyName"
            defaultValue={emergency?.name}
            minLength={2}
            maxLength={120}
            autoComplete="off"
            aria-describedby="emergency-help"
            required={required}
          />
          <small id="emergency-help">Por ejemplo: Rosa Mora, mamá.</small>
        </label>
        <label>
          Teléfono del contacto
          <input
            name="emergencyPhone"
            type="tel"
            defaultValue={emergency ? writtenPhone(emergency.phone) : ''}
            maxLength={25}
            autoComplete="off"
            required={required}
          />
        </label>
      </div>
    </fieldset>
  );
}

/** Null when both are empty, and a text to show when something is wrong. */
export function emergencyOf(data: FormData): Emergency | null | string {
  const [name, phone] = [data.get('emergencyName'), data.get('emergencyPhone')];
  if (!name && !phone) return null;
  const result = emergencySchema.safeParse({ name, phone });
  return result.success
    ? result.data
    : 'Revisá el contacto de emergencia: van el nombre y un teléfono de 8 números.';
}
