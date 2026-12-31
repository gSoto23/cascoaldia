import type { LibraryCourse } from '@radarepp/schema';

export const induction: LibraryCourse = {
  key: 'induction',
  name: 'Tu primer día en la planta',
  about:
    'Inducción general de seguridad para toda persona que empieza. La planta agrega sus rutas, sus contactos y su recorrido.',
  content: {
    lessons: [
      {
        title: 'La puerta',
        picture: 'day-gate',
        text: 'Llegás a producción por primera vez. Nadie te está esperando.',
        doTip: 'Entrá acompañado y con el equipo que pide la zona.',
        dontTip: 'No entrés a ver qué encontrás.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Entro y busco a alguien',
              right: false,
              then: 'Adentro hay rutas y máquinas que no conocés, y nadie sabe que entraste.',
            },
            {
              text: 'Espero y pido que me acompañen',
              right: true,
              then: 'Bien. Primero te enseñan la ruta y te dan tu equipo.',
            },
            {
              text: 'Tomo un casco y entro',
              right: false,
              then: 'El casco no te dice por dónde caminar ni qué más ocupás.',
            },
          ],
        },
      },
      {
        title: 'Las señales te hablan',
        picture: 'day-signs',
        text: 'El color y la forma te dicen qué hacer, aunque vayás de prisa.',
        doTip: 'Buscá la señal antes de entrar a cada zona.',
        dontTip: 'No tapés ni quités una señal.',
        activity: {
          kind: 'find',
          ask: 'Tocá cada señal para saber qué dice.',
          marked: true,
          spots: [
            {
              x: 84,
              y: 120,
              size: 50,
              name: 'Círculo azul',
              then: 'Es obligatorio. Esta te pide casco.',
            },
            {
              x: 200,
              y: 124,
              size: 50,
              name: 'Triángulo amarillo',
              then: 'Cuidado: hay un peligro cerca.',
            },
            {
              x: 316,
              y: 120,
              size: 50,
              name: 'Círculo rojo con raya',
              then: 'Prohibido. Por aquí no se pasa.',
            },
            {
              x: 142,
              y: 220,
              size: 40,
              name: 'Cuadro verde',
              then: 'Te lleva a la salida o a primeros auxilios.',
            },
            {
              x: 252,
              y: 220,
              size: 40,
              name: 'Cuadro rojo',
              then: 'Aquí está el equipo contra incendios.',
            },
          ],
        },
      },
      {
        title: 'Ubicate antes de empezar',
        picture: 'day-map',
        text: 'El punto azul sos vos. En una emergencia no hay tiempo de buscar.',
        doTip: 'Caminá hoy mismo hasta esos tres lugares en tu planta.',
        dontTip: 'No dejés cosas frente a una salida o un extintor.',
        activity: {
          kind: 'find',
          ask: 'Tocá la salida, los primeros auxilios y el extintor.',
          marked: false,
          spots: [
            {
              x: 351,
              y: 152,
              size: 28,
              name: 'Salida',
              then: 'Esa es tu salida. Tiene que estar siempre libre.',
            },
            {
              x: 337,
              y: 85,
              size: 28,
              name: 'Primeros auxilios',
              then: 'Ahí te atienden, aunque el golpe sea pequeño.',
            },
            {
              x: 67,
              y: 195,
              size: 28,
              name: 'Extintor',
              then: 'Lo usa quien está capacitado. Vos tenés que saber dónde está.',
            },
          ],
        },
      },
      {
        title: 'El atajo',
        picture: 'day-shortcut',
        text: 'La ruta verde rodea la máquina. Tu compañero te dice: vení por aquí, es más rápido.',
        doTip: 'Seguí la ruta marcada, aunque tardés más.',
        dontTip: 'No pasés por encima ni por debajo de una protección.',
        activity: {
          kind: 'choose',
          ask: '¿Qué le decís?',
          options: [
            {
              text: 'Voy, él tiene más experiencia',
              right: false,
              then: 'La experiencia no detiene la máquina. La baranda está ahí por algo.',
            },
            {
              text: 'Voy, pero con cuidado',
              right: false,
              then: 'Adentro, un tropiezo te lleva directo a la parte que se mueve.',
            },
            {
              text: 'Mejor vamos por la ruta',
              right: true,
              then: 'Bien. Decirlo en tu primer día también lo cuida a él.',
            },
          ],
        },
      },
      {
        title: '¿Lo hago, pregunto o no lo hago?',
        picture: 'day-odd',
        text: 'En el trabajo vas a decidir esto muchas veces al día.',
        doTip: 'Si algo se siente raro, pará, alejate y avisá.',
        dontTip: 'No adivinés para no quedar mal.',
        activity: {
          kind: 'sort',
          ask: 'Decidí qué harías en cada caso.',
          groups: ['Lo hago', 'Pregunto', 'No lo hago'],
          items: [
            {
              text: 'Ponerme el equipo que me dieron',
              group: 0,
              then: 'Usarlo y cuidarlo es parte de tu trabajo.',
            },
            {
              text: 'No entiendo una señal',
              group: 1,
              then: 'Preguntar toma un minuto y evita un accidente.',
            },
            {
              text: 'Quitar una protección para limpiar',
              group: 2,
              then: 'Sin autorización, nadie la quita.',
            },
            {
              text: 'Usar una máquina que nadie me enseñó',
              group: 2,
              then: 'Primero te capacitan y te autorizan.',
            },
            {
              text: 'La máquina suena distinto hoy',
              group: 1,
              then: 'Pará y avisá. Puede ser el inicio de una falla.',
            },
          ],
        },
      },
      {
        title: 'Una cortada pequeña',
        picture: 'day-cut',
        text: 'Faltan cinco minutos para salir y te cortaste un dedo. Casi no duele.',
        doTip: 'Que te atiendan y avisá el mismo día.',
        dontTip: 'No escondás una lesión, por pequeña que sea.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Me lavo y lo cuento el lunes',
              right: false,
              then: 'Se puede infectar, y nadie sabrá qué te cortó.',
            },
            {
              text: 'Pido atención y aviso ya',
              right: true,
              then: 'Bien. Te atienden, queda registrado y se corrige lo que te cortó.',
            },
            {
              text: 'Me pongo cinta y sigo',
              right: false,
              then: 'La herida queda sucia y el peligro sigue ahí para otra persona.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Ves un círculo azul con unas gafas. ¿Qué te pide?',
        options: ['Que tengás cuidado', 'Que usés gafas ahí', 'Que las gafas están prohibidas'],
        answer: 1,
      },
      {
        text: 'Te piden usar una máquina que nadie te enseñó. ¿Qué hacés?',
        options: ['Digo que primero me capaciten', 'La uso despacio', 'Miro a otro y lo copio'],
        answer: 0,
      },
      {
        text: 'Hay cajas frente a la salida. ¿Qué hacés?',
        options: ['Nada, es por un rato', 'Uso otra puerta', 'Aviso para que la despejen ya'],
        answer: 2,
      },
      {
        text: 'Te golpeaste, pero podés seguir. ¿Cuándo avisás?',
        options: ['Si me duele mañana', 'Hoy mismo', 'Cuando termine la semana'],
        answer: 1,
      },
      {
        text: 'Algo se siente peligroso y no sabés bien qué es. ¿Qué hacés?',
        options: ['Paro, me alejo y aviso', 'Sigo con cuidado', 'Espero a ver si pasa algo'],
        answer: 0,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
