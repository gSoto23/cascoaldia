import type { Picture } from '@radarepp/schema';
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

interface Props {
  title: string;
  name: string;
  value: Picture;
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
