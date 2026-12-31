import type { LibraryCourse } from '@radarepp/schema';

export const loads: LibraryCourse = {
  key: 'loads',
  name: 'Mover cargas sin lastimarte',
  about:
    'Para quien levanta, empuja o traslada cargas. Los pesos, las ayudas y la práctica los define la planta.',
  content: {
    lessons: [
      {
        title: 'La caja y la carretilla',
        picture: 'load-plan',
        text: 'La caja se ve pesada. La carretilla está a treinta metros y tu jefe tiene prisa.',
        doTip: 'La mejor forma de levantar algo pesado es no levantarlo.',
        dontTip: 'No probés «solo esta vez».',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'La levanto, es solo una vez',
              right: false,
              then: 'Una sola vez alcanza para lastimarte la espalda.',
            },
            {
              text: 'Voy por la carretilla',
              right: true,
              then: 'Bien. Un minuto de camino cuesta menos que una lesión.',
            },
            {
              text: 'Me pongo una faja y la levanto',
              right: false,
              then: 'No está demostrado que la faja proteja, y da falsa confianza.',
            },
          ],
        },
      },
      {
        title: 'Preguntale a la caja',
        picture: 'load-box',
        text: 'Antes de tocarla, la carga ya te dice si podés con ella.',
        doTip: 'Movela un poco antes, para sentir el peso.',
        dontTip: 'No levantés nada que te tape la vista.',
        activity: {
          kind: 'find',
          ask: 'Tocá lo que hay que revisar.',
          marked: true,
          spots: [
            {
              x: 144,
              y: 198,
              size: 36,
              name: 'El peso',
              then: 'Es demasiado para una sola persona. Buscá equipo o ayuda.',
            },
            {
              x: 255,
              y: 139,
              size: 34,
              name: 'El agarre',
              then: '¿Tiene de dónde sujetarla? Si no, se te resbala.',
            },
            {
              x: 304,
              y: 232,
              size: 28,
              name: 'El estado',
              then: 'Está rota abajo. Se puede abrir en el camino.',
            },
            {
              x: 200,
              y: 56,
              size: 28,
              name: 'El alto',
              then: 'Tan alta te tapa la vista al caminar.',
            },
          ],
        },
      },
      {
        title: 'El camino también pesa',
        picture: 'load-route',
        text: 'Vas a llevar una caja hasta el estante. Cargado no vas a poder ver bien el piso.',
        doTip: 'Caminá la ruta vacío y despejala primero.',
        dontTip: 'No confiés en que te la sabés de memoria.',
        activity: {
          kind: 'find',
          ask: 'Encontrá los cuatro estorbos.',
          marked: false,
          spots: [
            {
              x: 112,
              y: 262,
              size: 38,
              name: 'Charco',
              then: 'Con peso encima, resbalar es caer con todo.',
            },
            {
              x: 196,
              y: 264,
              size: 34,
              name: 'Manguera',
              then: 'No la vas a ver por encima de la caja.',
            },
            { x: 258, y: 242, size: 30, name: 'Tarima', then: 'Está justo donde ibas a pisar.' },
            {
              x: 229,
              y: 88,
              size: 36,
              name: 'Algo que cuelga',
              then: 'Queda a la altura de tu cabeza.',
            },
          ],
        },
      },
      {
        title: '¿Solo, entre dos o con equipo?',
        picture: 'load-team',
        text: 'Entre dos no se levanta el doble: se levanta menos, porque cuesta coordinarse.',
        doTip: 'Entre dos, una sola persona da la voz.',
        dontTip: 'No pidás ayuda a gritos cuando ya la tenés en el aire.',
        activity: {
          kind: 'sort',
          ask: 'Decidí cómo mover cada una.',
          groups: ['Solo', 'Entre dos', 'Con equipo'],
          items: [
            {
              text: 'Una caja liviana con agarraderas',
              group: 0,
              then: 'Pesa poco y se sujeta bien.',
            },
            {
              text: 'Un tubo liviano de cuatro metros',
              group: 1,
              then: 'No pesa, pero solo no controlás las puntas.',
            },
            {
              text: 'Un tambor lleno',
              group: 2,
              then: 'Ni entre dos. Lleva un equipo para tambores.',
            },
            {
              text: 'Cuarenta cajas al otro lado de la bodega',
              group: 2,
              then: 'Cada una pesa poco, pero cuarenta viajes cansan la espalda.',
            },
          ],
        },
      },
      {
        title: 'Si hay que levantarla',
        picture: 'load-lift',
        text: 'La carga es liviana y la ruta está libre. Ahora sí.',
        doTip: 'La carga va pegada al cuerpo, cerca de la cintura.',
        dontTip: 'No girés la espalda: girá con los pies.',
        activity: {
          kind: 'order',
          ask: 'Tocá los pasos en orden.',
          steps: [
            'Me acerco y abro los pies',
            'Doblo un poco las rodillas y la sujeto bien',
            'La levanto suave, pegada al cuerpo',
            'Giro moviendo los pies',
            'La bajo y luego la acomodo',
          ],
          then: 'Bien. Cerca, suave y sin torcerte.',
        },
      },
      {
        title: 'El tirón',
        picture: 'load-twinge',
        text: 'A media mañana sentís un tirón en la espalda. Faltan veinte cajas.',
        doTip: 'Avisá apenas empiece la molestia.',
        dontTip: 'No tapés el dolor con una pastilla para seguir.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Termino las veinte y descanso',
              right: false,
              then: 'Cada caja empeora lo que ya se lastimó.',
            },
            {
              text: 'Tomo algo para el dolor y sigo',
              right: false,
              then: 'Dejás de sentir el aviso, pero el daño sigue.',
            },
            {
              text: 'Paro y aviso ya',
              right: true,
              then: 'Bien. A tiempo se atiende mejor, y se revisa la tarea.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Una caja pesa mucho y hay una carretilla lejos. ¿Qué hacés?',
        options: ['La levanto con faja', 'Voy por la carretilla', 'La levanto rápido'],
        answer: 1,
      },
      {
        text: '¿Dónde va la carga al caminar?',
        options: [
          'Pegada al cuerpo, cerca de la cintura',
          'Con los brazos estirados',
          'Sobre un hombro',
        ],
        answer: 0,
      },
      {
        text: 'La carga te tapa la vista. ¿Qué hacés?',
        options: ['Camino despacio', 'Me asomo por un lado', 'La divido o uso un equipo'],
        answer: 2,
      },
      {
        text: 'Tenés la caja en las manos y hay que girar. ¿Cómo?',
        options: ['Muevo los pies', 'Tuerzo la espalda', 'Giro de un solo golpe'],
        answer: 0,
      },
      {
        text: 'Sentís un tirón al levantar. ¿Qué hacés?',
        options: ['Sigo más despacio', 'Paro y aviso', 'Cambio de brazo'],
        answer: 1,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
