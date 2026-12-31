import type { LibraryCourse } from '@radarepp/schema';

export const equipment: LibraryCourse = {
  key: 'equipment',
  name: 'Usar y cuidar tu equipo',
  about:
    'Para toda persona que usa equipo de protección. El equipo de cada puesto lo define la planta.',
  content: {
    lessons: [
      {
        title: 'Dos cascos',
        picture: 'epp-helmets',
        text: 'Los dos cascos se ven bien. A uno le cayó una llave ayer.',
        doTip: 'Cambiá el casco después de un golpe, aunque no se le vea nada.',
        dontTip: 'No lo pintés, no lo perforés y no lo dejés al sol.',
        activity: {
          kind: 'choose',
          ask: '¿Cuál te ponés?',
          options: [
            {
              text: 'Cualquiera, no tiene rajaduras',
              right: false,
              then: 'El daño puede quedar por dentro. Ese casco ya hizo su trabajo.',
            },
            {
              text: 'El que nadie ha golpeado',
              right: true,
              then: 'Bien. Un golpe fuerte gasta el casco por dentro.',
            },
            {
              text: 'El golpeado, solo por hoy',
              right: false,
              then: 'Hoy también puede caer algo, y quizá no aguante otra vez.',
            },
          ],
        },
      },
      {
        title: 'Buscá el daño',
        picture: 'epp-inspect',
        text: 'Revisar tu equipo toma menos de un minuto. En esta mesa hay tres cosas malas.',
        doTip: 'Revisalo cada día antes de ponértelo.',
        dontTip: 'No esperés a que se rompa del todo.',
        activity: {
          kind: 'find',
          ask: 'Tocá los tres daños.',
          marked: false,
          spots: [
            {
              x: 82,
              y: 134,
              size: 30,
              name: 'Casco rajado',
              then: 'Con una rajadura se cambia. No se pega.',
            },
            {
              x: 318,
              y: 133,
              size: 28,
              name: 'Guante roto',
              then: 'Por ese hueco entra lo que corta o quema.',
            },
            {
              x: 226,
              y: 254,
              size: 30,
              name: 'Suela despegada',
              then: 'Te hace tropezar y deja entrar líquidos.',
            },
          ],
        },
      },
      {
        title: '¿Se usa o se cambia?',
        picture: 'epp-inspect',
        text: 'No todo lo viejo está malo, ni todo lo que se ve bien sirve.',
        doTip: 'Pedí el cambio apenas veás el daño.',
        dontTip: 'No guardés equipo malo donde otro lo pueda tomar.',
        activity: {
          kind: 'sort',
          ask: 'Decidí qué hacer con cada cosa.',
          groups: ['Se usa', 'Se cambia'],
          items: [
            { text: 'Guante sucio, pero entero', group: 0, then: 'Limpialo y revisalo otra vez.' },
            { text: 'Guante tieso y descolorido', group: 1, then: 'Así ya no protege igual.' },
            {
              text: 'Casco con una calcomanía de la casa',
              group: 1,
              then: 'Puede tapar una rajadura. Que lo revisen o lo cambien.',
            },
            {
              text: 'Zapatos con los cordones nuevos',
              group: 0,
              then: 'Bien. Un cordón malo se cambia sin botar el zapato.',
            },
            {
              text: 'Tapón de espuma sucio',
              group: 1,
              then: 'Te puede enfermar el oído. Usá uno limpio.',
            },
          ],
        },
      },
      {
        title: 'El tapón bien puesto',
        picture: 'epp-earplug',
        text: 'Un tapón mal puesto casi no protege. Con las manos limpias, se pone así.',
        doTip: 'Si tu voz se oye apagada, quedó bien.',
        dontTip: 'No entrés al ruido con uno solo.',
        activity: {
          kind: 'order',
          ask: 'Tocá los pasos en orden.',
          steps: [
            'Lo enrollo hasta dejarlo delgado',
            'Con la otra mano, jalo la oreja hacia arriba y atrás',
            'Lo meto en el oído',
            'Lo sostengo hasta que se infle',
          ],
          then: 'Bien. Jalar la oreja abre el camino, y sostenerlo evita que se salga.',
        },
      },
      {
        title: 'Cuando el guante es el peligro',
        picture: 'epp-drill',
        text: 'Vas a perforar una pieza. La broca gira y tenés los guantes puestos.',
        doTip: 'Seguí el procedimiento de esa máquina.',
        dontTip: 'No usés guantes, anillos ni mangas flojas cerca de algo que gira.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Uso guantes más ajustados',
              right: false,
              then: 'La broca igual atrapa la tela y se lleva la mano.',
            },
            {
              text: 'Me los quito y prenso la pieza',
              right: true,
              then: 'Bien. La prensa sostiene la pieza y tus manos quedan lejos.',
            },
            {
              text: 'Sostengo la pieza con la mano',
              right: false,
              then: 'Si la broca se traba, la pieza gira y te golpea.',
            },
          ],
        },
      },
      {
        title: 'Se rompió y no hay otro',
        picture: 'epp-spare',
        text: 'Se te quebraron las gafas. No hay repuesto y el trabajo es urgente.',
        doTip: 'Avisá apenas algo se dañe o se pierda.',
        dontTip: 'No empecés la tarea sin el equipo que pide.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Uso mis anteojos de siempre',
              right: false,
              then: 'No están hechos para aguantar un golpe.',
            },
            {
              text: 'Termino rápido, sin gafas',
              right: false,
              then: 'Un segundo alcanza para perder un ojo.',
            },
            {
              text: 'No empiezo y pido el cambio',
              right: true,
              then: 'Bien. La empresa tiene que dártelas, y la tarea espera.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'A tu casco le cayó una herramienta y no se le ve nada. ¿Qué hacés?',
        options: ['Lo sigo usando', 'Lo cambio', 'Lo guardo para las visitas'],
        answer: 1,
      },
      {
        text: '¿Cuándo revisás tus guantes?',
        options: ['Antes de cada uso', 'Una vez al mes', 'Cuando se rompen'],
        answer: 0,
      },
      {
        text: '¿Cómo sabés que el tapón quedó bien?',
        options: ['Porque queda por fuera', 'Porque me duele', 'Porque mi voz se oye apagada'],
        answer: 2,
      },
      {
        text: 'Vas a usar un taladro de banco. ¿Qué hacés con los guantes?',
        options: ['Me pongo unos gruesos', 'Me los quito cerca de la broca', 'Uso solo uno'],
        answer: 1,
      },
      {
        text: 'Tu equipo se dañó y no hay repuesto. ¿Qué hacés?',
        options: [
          'Aviso y no empiezo la tarea',
          'Pido uno prestado, aunque no me quede',
          'Trabajo con más cuidado',
        ],
        answer: 0,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
