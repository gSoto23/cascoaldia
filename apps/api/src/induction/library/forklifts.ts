import type { LibraryCourse } from '@radarepp/schema';

export const forklifts: LibraryCourse = {
  key: 'forklifts',
  name: 'Peatones y montacargas',
  about: 'Para toda persona que camina por donde pasan montacargas. No autoriza a manejar uno.',
  content: {
    lessons: [
      {
        title: 'Pesa mucho y no frena de una',
        picture: 'forklift-distance',
        text: 'Un montacargas con su carga puede pesar cinco toneladas o más. Aunque vaya despacio, necesita espacio para detenerse. Si te metés en su camino, quizá no logre frenar a tiempo.',
        doTip: 'Mantené distancia y dejalo pasar primero.',
        dontTip: 'No te le atravesés, ni aunque vaya despacio.',
      },
      {
        title: 'Quizá no te ve',
        picture: 'forklift-blind',
        text: 'El montacargas trae una carga alta y avanza hacia vos.',
        doTip: 'Usá el chaleco y ponete donde te puedan ver.',
        dontTip: 'No des por hecho que ya te vieron.',
        activity: {
          kind: 'choose',
          ask: '¿Qué ve quien maneja?',
          options: [
            {
              text: 'Me ve, porque yo lo veo',
              right: false,
              then: 'La carga le tapa la vista. Para esa persona, ahí no hay nadie.',
            },
            {
              text: 'Me ve por el chaleco',
              right: false,
              then: 'El chaleco ayuda, pero no atraviesa la carga.',
            },
            {
              text: 'Quizá no me ve',
              right: true,
              then: 'Bien. Quitate del camino y ponete donde te pueda ver.',
            },
          ],
        },
      },
      {
        title: 'Cuidado con la parte de atrás',
        picture: 'forklift-turn',
        text: 'El montacargas va a doblar. Gira con las ruedas de atrás, así que la parte trasera se abre hacia afuera.',
        doTip: 'Esperá lejos hasta que termine de girar.',
        dontTip: 'No caminés a la par ni pasés por detrás.',
        activity: {
          kind: 'find',
          ask: 'Tocá a quien corre peligro y la parte que golpea.',
          marked: false,
          spots: [
            {
              x: 139,
              y: 203,
              size: 36,
              name: 'La persona junto a la pared',
              then: 'Quedaría prensada: no tiene para dónde salir.',
            },
            {
              x: 165,
              y: 125,
              size: 40,
              name: 'La parte de atrás',
              then: 'Esta es la que se abre al girar.',
            },
          ],
        },
      },
      {
        title: 'Caminá por tu ruta',
        picture: 'forklift-route',
        text: 'Usá el paso marcado para peatones, aunque el camino sea más largo. Cruzá solo por los cruces marcados. En las esquinas, puertas y salidas de pasillo, detenete antes de asomarte.',
        doTip: 'Guardá el celular y quitate los audífonos al caminar.',
        dontTip: 'No cortés camino por el pasillo de los montacargas.',
      },
      {
        title: 'Pará, mirá y esperá la señal',
        picture: 'forklift-signal',
        text: 'El montacargas se detuvo frente al cruce. Todavía no sabés si te vio.',
        doTip: 'Si no hay señal, esperá.',
        dontTip: 'No te acerqués a hablarle mientras se mueve.',
        activity: {
          kind: 'order',
          ask: '¿Cómo cruzás? Tocá los pasos en orden.',
          steps: [
            'Paro antes del cruce',
            'Miro a los dos lados',
            'Busco los ojos de quien maneja',
            'Espero su señal',
            'Cruzo caminando',
          ],
          then: 'Bien. Que esté detenido no basta: tiene que verte y darte el paso.',
        },
      },
      {
        title: 'Nunca debajo de la carga',
        picture: 'forklift-load',
        text: 'La carga está levantada y tu herramienta quedó debajo. Es estirar la mano y ya.',
        doTip: 'Rodeá la zona y esperá a que bajen la carga.',
        dontTip: 'No ayudés a cargar si no te capacitaron y autorizaron.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            { text: 'La saco rápido', right: false, then: 'Una carga no avisa antes de caer.' },
            {
              text: 'La saco, pero con casco',
              right: false,
              then: 'El casco no aguanta una tarima llena.',
            },
            { text: 'Espero a que la bajen', right: true, then: 'Bien. La herramienta espera.' },
          ],
        },
      },
      {
        title: 'Si casi pasa, avisá',
        picture: 'forklift-report',
        text: 'Un susto hoy puede ser un golpe mañana.',
        doTip: 'Avisale de una vez a tu jefatura o a salud ocupacional.',
        dontTip: 'No te lo guardés porque nadie salió golpeado.',
        activity: {
          kind: 'sort',
          ask: '¿Lo reportás?',
          groups: ['Sí', 'No hace falta'],
          items: [
            { text: 'Frenó a un metro de mí', group: 0, then: 'Eso fue casi un accidente.' },
            {
              text: 'Ya no se ven las marcas del piso',
              group: 0,
              then: 'Sin marcas, nadie sabe por dónde ir.',
            },
            {
              text: 'Se detuvo y me dio el paso',
              group: 1,
              then: 'Así debe ser. Dale las gracias.',
            },
            {
              text: 'Hay tarimas en la ruta peatonal',
              group: 0,
              then: 'Obligan a la gente a caminar entre montacargas.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Vas a cruzar y viene un montacargas despacio. ¿Qué hacés?',
        options: [
          'Cruzo rápido, porque viene despacio',
          'Me detengo y lo dejo pasar',
          'Le levanto la mano y cruzo',
        ],
        answer: 1,
      },
      {
        text: 'Ves un montacargas con una carga alta. ¿Qué es lo más seguro pensar?',
        options: [
          'Que ya me vio, porque yo lo veo',
          'Que me ve por el chaleco',
          'Que quizá no me ve',
        ],
        answer: 2,
      },
      {
        text: 'El montacargas está girando en un pasillo. ¿Dónde esperás?',
        options: [
          'Lejos, hasta que termine',
          'Detrás, porque va hacia adelante',
          'A la par, pegado al estante',
        ],
        answer: 0,
      },
      {
        text: 'Quien maneja se detuvo, pero no te ha mirado. ¿Cruzás?',
        options: [
          'Sí, porque ya se detuvo',
          'Sí, si paso corriendo',
          'No, espero a que me mire y me haga la señal',
        ],
        answer: 2,
      },
      {
        text: 'La carga está levantada y tu herramienta quedó debajo. ¿Qué hacés?',
        options: ['Espero a que bajen la carga', 'La saco rápido', 'La saco si tengo casco'],
        answer: 0,
      },
      {
        text: 'Un montacargas casi te golpea, pero no pasó nada. ¿Qué hacés?',
        options: [
          'Nada, porque no hubo golpe',
          'Aviso de una vez a mi jefatura o a salud ocupacional',
          'Lo comento si vuelve a pasar',
        ],
        answer: 1,
      },
    ],
    minCorrect: 5,
    validDays: 365,
  },
};
