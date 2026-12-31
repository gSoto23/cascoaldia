import type { CourseContent, Lesson, Question } from '@radarepp/schema';

/** What the voice says in a lesson, one line for each pause. */
export const spoken = ({ title, text, doTip, dontTip }: Lesson) =>
  [`${title}.`, text, doTip && `Sí: ${doTip}`, dontTip && `No: ${dontTip}`]
    .filter(Boolean)
    .join('\n');

const positions = ['Primera', 'Segunda', 'Tercera', 'Cuarta'];

/** What the voice says in a question. It never says which option is right. */
export const asked = ({ text, options }: Pick<Question, 'text' | 'options'>) =>
  [text, ...options.map((option, i) => `${positions[i]} opción: ${option}.`)].join('\n');

/**
 * Courses that are already written. The manager reads one, adds what is particular to the plant
 * and publishes it. Nobody endorses them. Sources: docs/capacitaciones.md.
 */
export const readyCourses: { name: string; content: CourseContent }[] = [
  {
    name: 'Peatones y montacargas',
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
          text: 'El mástil y la carga le tapan la vista a quien maneja. Con una carga alta puede que avance en reversa. Que vos veás el montacargas no quiere decir que te vieron a vos.',
          doTip: 'Usá el chaleco y ponete donde te puedan ver.',
          dontTip: 'No des por hecho que ya te vieron.',
        },
        {
          title: 'Cuidado con la parte de atrás',
          picture: 'forklift-turn',
          text: 'El montacargas gira con las ruedas de atrás. Por eso, cuando dobla, la parte trasera se abre hacia afuera. Te puede golpear o prensar contra un estante o una pared.',
          doTip: 'Esperá lejos hasta que termine de girar.',
          dontTip: 'No caminés a la par ni pasés por detrás.',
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
          text: 'Antes de cruzar, pará y mirá a los dos lados. Buscá los ojos de quien maneja. Cruzá cuando el montacargas esté detenido y esa persona te haga una señal clara de que podés pasar.',
          doTip: 'Si no hay señal, esperá.',
          dontTip: 'No te acerqués a hablarle mientras se mueve.',
        },
        {
          title: 'Nunca debajo de la carga',
          picture: 'forklift-load',
          text: 'Una carga levantada se puede caer. No pasés ni te parés debajo, ni un segundo. Tampoco te subás al montacargas: ni de pasajero, ni sobre las horquillas para alcanzar algo.',
          doTip: 'Rodeá la zona y esperá a que bajen la carga.',
          dontTip: 'No ayudés a cargar si no te capacitaron y autorizaron.',
        },
        {
          title: 'Si casi pasa, avisá',
          picture: 'forklift-report',
          text: 'Un susto hoy puede ser un golpe mañana. Avisá si casi te golpean, si la ruta está tapada, si no se ven las marcas del piso o si alguien maneja muy rápido.',
          doTip: 'Avisale de una vez a tu jefatura o a salud ocupacional.',
          dontTip: 'No te lo guardés porque nadie salió golpeado.',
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
  },
];
