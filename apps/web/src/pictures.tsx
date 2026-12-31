import type { Lesson, Picture, Situation } from '@radarepp/schema';
import { situations } from './scenes/index.js';
import { Sign } from './signs.js';

export const pictureNames: Record<Picture, string> = {
  helmet: 'Casco',
  bumpcap: 'Gorra antigolpe',
  chinstrap: 'Barbiquejo',
  glasses: 'Lentes',
  goggles: 'Gafas cerradas',
  faceshield: 'Careta facial',
  weldingmask: 'Careta de soldar',
  earplugs: 'Tapones',
  earmuffs: 'Orejeras',
  mask: 'Mascarilla desechable',
  halfmask: 'Respirador de media cara',
  fullmask: 'Respirador de cara completa',
  gloves: 'Guantes',
  sleeves: 'Mangas',
  vest: 'Chaleco',
  shirt: 'Camisa',
  trousers: 'Pantalón',
  coverall: 'Overol',
  raincoat: 'Capa',
  apron: 'Delantal',
  harness: 'Arnés',
  lifeline: 'Línea de vida',
  belt: 'Faja',
  shoes: 'Zapatos o botas',
  other: 'Otro',
};

/** By the part of the body it protects, as people look for it. */
const groups: [string, Picture[]][] = [
  ['Cabeza', ['helmet', 'bumpcap', 'chinstrap']],
  ['Ojos y cara', ['glasses', 'goggles', 'faceshield', 'weldingmask']],
  ['Oídos', ['earplugs', 'earmuffs']],
  ['Respiración', ['mask', 'halfmask', 'fullmask']],
  ['Manos y brazos', ['gloves', 'sleeves']],
  ['Cuerpo', ['vest', 'shirt', 'trousers', 'coverall', 'raincoat', 'apron', 'belt']],
  ['Alturas', ['harness', 'lifeline']],
  ['Pies', ['shoes']],
  ['Otro', ['other']],
];

/** The ones offered to a plant that writes its own course. The rest belong to the library. */
export const situationNames: Partial<Record<Situation, string>> = {
  'forklift-distance': 'Dejar espacio',
  'forklift-blind': 'No te ve',
  'forklift-turn': 'Al girar',
  'forklift-route': 'Tu ruta',
  'forklift-signal': 'Esperar la señal',
  'forklift-load': 'Carga levantada',
  'forklift-report': 'Avisar un susto',
};

interface SituationProps {
  name: string;
  value: Lesson['picture'];
  onChange: (situation: Situation) => void;
}

/** The other drawings a lesson can have. The same name makes them one choice with the equipment. */
export function SituationInput({ name, value, onChange }: SituationProps) {
  return (
    <fieldset>
      <legend>O una situación con montacargas</legend>
      <div className="pictures situations">
        {(Object.keys(situationNames) as Situation[]).map((situation) => (
          <label key={situation}>
            <input
              type="radio"
              name={name}
              value={situation}
              checked={situation === value}
              onChange={() => {
                onChange(situation);
              }}
            />
            {situations[situation]}
            {situationNames[situation]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface Props {
  title: string;
  name: string;
  /** Nothing is marked when it is not equipment. */
  value: Lesson['picture'];
  onChange: (picture: Picture) => void;
}

export function PictureInput({ title, name, value, onChange }: Props) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="picture-groups">
        {groups.map(([group, pictures]) => (
          <div key={group} role="group" aria-label={group}>
            <small aria-hidden="true">{group}</small>
            <div className="pictures">
              {pictures.map((picture) => (
                <label key={picture}>
                  <input
                    type="radio"
                    name={name}
                    value={picture}
                    checked={picture === value}
                    onChange={() => {
                      onChange(picture);
                    }}
                  />
                  <Sign tone="do" show={picture} size={56} />
                  {pictureNames[picture]}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
