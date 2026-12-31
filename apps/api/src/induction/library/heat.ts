import type { LibraryCourse } from '@radarepp/schema';

export const heat: LibraryCourse = {
  key: 'heat',
  name: 'Trabajar con calor',
  about:
    'Para quien trabaja al sol o en zonas calientes. Los descansos, la sombra y el agua los organiza la planta.',
  content: {
    lessons: [
      {
        title: 'Luis empieza hoy',
        picture: 'heat-morning',
        text: 'Es fuerte y tiene ganas. Nunca ha trabajado con este calor.',
        doTip: 'Quien empieza, o vuelve después de varios días, sube poco a poco.',
        dontTip: 'No lo pongás a probar cuánto aguanta.',
        activity: {
          kind: 'choose',
          ask: '¿Cuánto calor aguanta el primer día?',
          options: [
            {
              text: 'Todo el turno, para que se acostumbre',
              right: false,
              then: 'Los primeros días son los más peligrosos.',
            },
            {
              text: 'Una parte del turno, con un compañero',
              right: true,
              then: 'Bien. Cerca de una quinta parte hoy, y un poco más cada día.',
            },
            {
              text: 'Que él diga cuándo parar',
              right: false,
              then: 'El calor confunde. Quizá no se dé cuenta a tiempo.',
            },
          ],
        },
      },
      {
        title: 'El agua, antes de la sed',
        picture: 'heat-water',
        text: 'Cuando sentís sed, tu cuerpo ya perdió mucha agua.',
        doTip: 'Un vaso cada quince o veinte minutos, y descanso a la sombra.',
        dontTip: 'No tomés más de seis vasos en una hora.',
        activity: {
          kind: 'sort',
          ask: '¿Ayuda o empeora?',
          groups: ['Ayuda', 'Empeora'],
          items: [
            {
              text: 'Un vaso de agua cada veinte minutos',
              group: 0,
              then: 'Poco y seguido es lo que mejor funciona.',
            },
            {
              text: 'Bebida energética',
              group: 1,
              then: 'Tiene mucha cafeína y acelera el corazón.',
            },
            { text: 'Tomar solo cuando tengo sed', group: 1, then: 'La sed llega tarde.' },
            {
              text: 'Descansar a la sombra',
              group: 0,
              then: 'El cuerpo aprovecha para enfriarse.',
            },
            {
              text: 'Cervezas la noche anterior',
              group: 1,
              then: 'Amanecés con menos agua en el cuerpo.',
            },
          ],
        },
      },
      {
        title: 'Tu cuerpo avisa',
        picture: 'heat-signs',
        text: 'Mirá a tu compañero. El calor se nota antes de que se caiga.',
        doTip: 'Cuidense de dos en dos: uno ve lo que el otro no siente.',
        dontTip: 'No te aguantés para no quedar mal.',
        activity: {
          kind: 'find',
          ask: 'Tocá dónde avisa el cuerpo.',
          marked: true,
          spots: [
            {
              x: 200,
              y: 48,
              size: 32,
              name: 'La cabeza',
              then: 'Dolor de cabeza o mareo. Pará y buscá sombra.',
            },
            {
              x: 200,
              y: 130,
              size: 34,
              name: 'El estómago',
              then: 'Náuseas. No es algo que comiste: es el calor.',
            },
            {
              x: 146,
              y: 160,
              size: 28,
              name: 'La piel',
              then: 'Mucho sudor. Estás perdiendo agua rápido.',
            },
            {
              x: 200,
              y: 212,
              size: 32,
              name: 'Las piernas',
              then: 'Debilidad o calambres. Sentate y tomá agua.',
            },
          ],
        },
      },
      {
        title: '¿Descanso o emergencia?',
        picture: 'heat-emergency',
        text: 'Unas señales piden sombra y agua. Otras piden una ambulancia.',
        doTip: 'Si dudás, tratalo como emergencia.',
        dontTip: 'No esperés a que deje de sudar: el golpe de calor también suda.',
        activity: {
          kind: 'sort',
          ask: 'Decidí en cada caso.',
          groups: ['Sombra y agua', 'Llamo al 9-1-1'],
          items: [
            {
              text: 'Le duele la cabeza y suda mucho',
              group: 0,
              then: 'Que pare y se enfríe. No lo dejés solo.',
            },
            { text: 'Habla enredado', group: 1, then: 'El calor ya le afecta el cerebro.' },
            {
              text: 'Está débil y con náuseas',
              group: 0,
              then: 'Sombra, sorbos de agua y alguien a su lado.',
            },
            { text: 'Se desmayó', group: 1, then: 'Es una emergencia, aunque despierte.' },
            {
              text: 'Está confundido y muy caliente',
              group: 1,
              then: 'Es golpe de calor. Puede morir en minutos.',
            },
          ],
        },
      },
      {
        title: '«Estoy bien»',
        picture: 'heat-confused',
        text: 'Tu compañero camina raro y no sabe qué día es. Te dice que está bien.',
        doTip: 'Creele a lo que ves, no a lo que dice.',
        dontTip: 'No lo mandés solo a la casa ni al baño.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Le creo y sigo atento',
              right: false,
              then: 'La confusión es la señal más grave. Él no la nota.',
            },
            {
              text: 'Le doy bastante agua',
              right: false,
              then: 'Confundido se puede ahogar. Primero la ambulancia.',
            },
            {
              text: 'Llamo al 9-1-1 y lo enfrío',
              right: true,
              then: 'Bien. Llamar y enfriar ya le puede salvar la vida.',
            },
          ],
        },
      },
      {
        title: 'Mientras llega la ambulancia',
        picture: 'heat-first-aid',
        text: 'Lo que hagás en estos minutos es lo que más cuenta.',
        doTip: 'Enfriá sobre todo la cabeza, el cuello, las axilas y la ingle.',
        dontTip: 'Si está desmayado, confundido o vomita, no le dés nada de beber.',
        activity: {
          kind: 'order',
          ask: 'Tocá los pasos en orden.',
          steps: [
            'Llamo al 9-1-1',
            'Lo llevo a la sombra',
            'Le quito la ropa de más',
            'Lo mojo con agua fría y le doy aire',
            'Me quedo con él hasta que lleguen',
          ],
          then: 'Bien. Enfriar de una vez es el mejor primer auxilio.',
        },
      },
    ],
    questions: [
      {
        text: '¿Cuándo tomás agua?',
        options: ['Cuando tengo sed', 'Cada quince o veinte minutos', 'Solo en el almuerzo'],
        answer: 1,
      },
      {
        text: 'Una persona nueva empieza hoy con calor. ¿Cómo trabaja?',
        options: ['Una parte del turno, acompañada', 'El turno completo', 'Sola, a su ritmo'],
        answer: 0,
      },
      {
        text: 'Tu compañero está confundido, pero suda. ¿Es una emergencia?',
        options: ['No, porque suda', 'Solo si se desmaya', 'Sí, llamo al 9-1-1'],
        answer: 2,
      },
      {
        text: 'Mientras llega la ambulancia, ¿qué hacés?',
        options: [
          'Lo enfrío con agua a la sombra',
          'Lo dejo descansar solo',
          'Le doy una pastilla',
        ],
        answer: 0,
      },
      {
        text: 'Te duele la cabeza y estás mareado. ¿Qué hacés?',
        options: ['Termino y descanso', 'Paro, busco sombra y aviso', 'Tomo una bebida energética'],
        answer: 1,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
