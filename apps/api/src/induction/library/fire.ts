import type { LibraryCourse } from '@radarepp/schema';

export const fire: LibraryCourse = {
  key: 'fire',
  name: 'Fuego: ¿lo apago o me voy?',
  about:
    'Para toda persona. No reemplaza la práctica con un extintor real, que se hace en la planta.',
  content: {
    lessons: [
      {
        title: 'Un basurero en llamas',
        picture: 'fire-start',
        text: 'El fuego es pequeño y la salida está detrás de vos. Nadie más lo ha visto.',
        doTip: 'Avisá siempre primero, aunque creás que lo podés apagar.',
        dontTip: 'No dejés que el fuego quede entre vos y la salida.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés primero?',
          options: [
            {
              text: 'Doy la alarma',
              right: true,
              then: 'Bien. Si no lo lográs apagar, los demás ya van saliendo.',
            },
            {
              text: 'Corro por el extintor',
              right: false,
              then: 'Si algo sale mal, nadie sabe que hay un incendio.',
            },
            {
              text: 'Le doy vuelta para verlo mejor',
              right: false,
              then: 'Quedarías con el fuego entre vos y la salida.',
            },
          ],
        },
      },
      {
        title: '¿Lo apagás o te vas?',
        picture: 'fire-decide',
        text: 'Solo se intenta si ya avisaron, es pequeño, tenés salida y sabés usar el extintor. Si falta una cosa, te vas.',
        doTip: 'Si dudás, andate y llamá al 9-1-1.',
        dontTip: 'No busqués un segundo extintor.',
        activity: {
          kind: 'sort',
          ask: 'Decidí en cada caso.',
          groups: ['Lo intento', 'Me voy'],
          items: [
            {
              text: 'Papel en un basurero; ya avisaron y me capacitaron',
              group: 0,
              then: 'Se cumple todo. Un extintor, y si no se apaga, te vas.',
            },
            { text: 'El fuego ya va por el techo', group: 1, then: 'Eso ya es de Bomberos.' },
            {
              text: 'Es pequeño, pero hay mucho humo',
              group: 1,
              then: 'El humo te puede desmayar antes que el fuego.',
            },
            {
              text: 'Nunca he usado un extintor',
              group: 1,
              then: 'No es momento de aprender. Avisá y salí.',
            },
            {
              text: 'El extintor se acabó y sigue ardiendo',
              group: 1,
              then: 'Ya hiciste lo que se podía. Salí.',
            },
          ],
        },
      },
      {
        title: 'Conocelo antes',
        picture: 'fire-extinguisher',
        text: 'Un extintor dura segundos, no minutos. Conviene conocerlo desde antes.',
        doTip: 'Mirá dónde está el más cercano a tu puesto.',
        dontTip: 'No le pongás cosas al frente.',
        activity: {
          kind: 'find',
          ask: 'Tocá sus partes.',
          marked: true,
          spots: [
            {
              x: 228,
              y: 12,
              size: 26,
              name: 'Seguro',
              then: 'Evita que se dispare solo. Se quita al usarlo.',
            },
            {
              x: 176,
              y: 64,
              size: 26,
              name: 'Aguja',
              then: 'En verde tiene presión. Si no, avisá.',
            },
            { x: 195, y: 165, size: 34, name: 'Etiqueta', then: 'Dice para cuál fuego sirve.' },
            {
              x: 124,
              y: 222,
              size: 30,
              name: 'Boquilla',
              then: 'Por aquí sale. Apunta a la base del fuego.',
            },
          ],
        },
      },
      {
        title: 'Los cuatro pasos',
        picture: 'fire-use',
        text: 'Estás a unos pasos del fuego, con la salida a tu espalda.',
        doTip: 'Al terminar, alejate caminando hacia atrás.',
        dontTip: 'No le apuntés a las llamas: el fuego vive en la base.',
        activity: {
          kind: 'order',
          ask: 'Tocá los pasos en orden.',
          steps: [
            'Halá el seguro',
            'Apuntá a la base del fuego',
            'Apretá la manija',
            'Barré de lado a lado',
          ],
          then: 'Eso es: halá, apuntá, apretá y barré.',
        },
      },
      {
        title: '¿Con qué se apaga?',
        picture: 'fire-kinds',
        text: 'Echar agua donde no va puede ser peor que no hacer nada.',
        doTip: 'Leé la etiqueta del extintor de tu zona.',
        dontTip: 'Nunca echés agua a la electricidad ni al aceite caliente.',
        activity: {
          kind: 'sort',
          ask: '¿Se le puede echar agua?',
          groups: ['Sí', 'No'],
          items: [
            { text: 'Cartón y madera', group: 0, then: 'Es fuego clase A. El agua lo enfría.' },
            {
              text: 'Un panel eléctrico',
              group: 1,
              then: 'Clase C. El agua conduce la corriente y te electrocuta.',
            },
            {
              text: 'Aceite de cocina hirviendo',
              group: 1,
              then: 'Clase K. El agua lo hace saltar encendido.',
            },
            { text: 'Gasolina', group: 1, then: 'Clase B. El agua riega el fuego.' },
          ],
        },
      },
      {
        title: 'Hay humo en el pasillo',
        picture: 'fire-smoke',
        text: 'Vas saliendo y el humo ya cubre el techo.',
        doTip: 'Cerrá las puertas al pasar, sin seguro.',
        dontTip: 'No te devolvás por nada ni por nadie: avisale a Bomberos.',
        activity: {
          kind: 'choose',
          ask: '¿Cómo salís?',
          options: [
            {
              text: 'Corriendo y de pie',
              right: false,
              then: 'Arriba está lo más caliente y lo más tóxico.',
            },
            {
              text: 'Agachado, por la ruta de salida',
              right: true,
              then: 'Bien. Cerca del piso el aire está más limpio.',
            },
            { text: 'Espero a que se despeje', right: false, then: 'El humo aumenta, no se va.' },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Ves un fuego pequeño. ¿Qué hacés primero?',
        options: ['Lo apago', 'Doy la alarma', 'Le tomo una foto'],
        answer: 1,
      },
      {
        text: 'El fuego quedó entre vos y la salida que conocés. ¿Intentás apagarlo?',
        options: ['Sí, rápido', 'Sí, si es pequeño', 'No, salgo por otra ruta'],
        answer: 2,
      },
      {
        text: '¿A dónde apuntás el extintor?',
        options: ['A la base del fuego', 'A la punta de las llamas', 'Al humo'],
        answer: 0,
      },
      {
        text: 'Se quema un panel eléctrico. ¿Qué nunca hacés?',
        options: ['Avisar', 'Echarle agua', 'Alejarme'],
        answer: 1,
      },
      {
        text: 'Se acabó el extintor y el fuego sigue. ¿Qué hacés?',
        options: ['Busco otro extintor', 'Echo agua', 'Salgo'],
        answer: 2,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
