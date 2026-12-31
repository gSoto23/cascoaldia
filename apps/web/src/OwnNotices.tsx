import { incidentNoticesSchema } from '@radarepp/schema';
import { useData } from './api.js';
import { addDays, today, written } from './dates.js';
import { Telling } from './Incidents.js';
import { Sign } from './signs.js';

/** After this it is only next to their rights. */
const RECENT_DAYS = 30;

/** What the person was told about their own data. Nothing when there is nothing. */
export function OwnNotices({ plant, recent }: { plant: string; recent?: boolean }) {
  const { data } = useData(incidentNoticesSchema, '/profile/incidents');
  const since = recent ? addDays(today(), -RECENT_DAYS) : '';
  return data?.notices
    .filter(({ toldOn }) => toldOn >= since)
    .map((notice) => (
      <section key={notice.id} className="part stack">
        <div className="row">
          <Sign tone="warn" show="exclamation" size={40} />
          <h2 className="grow">Aviso sobre tus datos</h2>
        </div>
        <p>
          El {written(notice.occurredOn)} hubo un incidente con datos que guarda {plant}, y los
          tuyos están entre ellos.
        </p>
        <Telling {...notice} />
      </section>
    ));
}
