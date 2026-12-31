import type { LibraryCourse } from '@radarepp/schema';

export const emergency: LibraryCourse = {
  key: 'emergency',
  name: 'Sismo y evacuación',
  about:
    'Para toda persona. La planta agrega sus zonas seguras, sus rutas y su punto de reunión, y lo practica con un simulacro.',
  content: {
    lessons: [
      {
        title: 'Empieza a temblar',
        picture: 'quake-start',
        text: 'Estás junto a una mesa fuerte. Todo se mueve. Tenés segundos.',
        doTip: 'Alejate de ventanas y de lo que pueda caer.',
        dontTip: 'No salgás corriendo mientras tiembla.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Corro a la salida',
              right: false,
              then: 'Mientras tiembla te podés caer, o te cae algo encima.',
            },
            {
              text: 'Me meto debajo de la mesa',
              right: true,
              then: 'Bien. Lo que cae pega en la mesa y no en vos.',
            },
            {
              text: 'Me quedo quieto, de pie',
              right: false,
              then: 'De pie sos blanco de lo que cae, y te podés caer.',
            },
          ],
        },
      },
      {
        title: 'Tres movimientos',
        picture: 'quake-cover',
        text: 'Si los practicás hoy, tu cuerpo los hace solo el día que tiembla.',
        doTip: 'Sin mesa: agachate junto a una pared interna y cubrite cabeza y cuello.',
        dontTip: 'No te levantés hasta que pare.',
        activity: {
          kind: 'order',
          ask: 'Tocá los movimientos en orden.',
          steps: ['Me agacho', 'Me cubro la cabeza y el cuello', 'Me sujeto hasta que pare'],
          then: 'Eso es: agacharse, cubrirse y sujetarse. Hacelo ahora, donde estás.',
        },
      },
      {
        title: 'Junto a los estantes',
        picture: 'quake-racks',
        text: 'Otro día tiembla y estás al lado de un estante alto y cargado.',
        doTip: 'Aprendete hoy las zonas seguras de donde trabajás.',
        dontTip: 'No te agarrés de un estante ni usés el ascensor.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Sostengo el estante',
              right: false,
              then: 'Pesa mucho más que vos. Si cae, te aplasta.',
            },
            {
              text: 'Me cubro ahí mismo',
              right: false,
              then: 'Quedás justo donde van a caer las cajas.',
            },
            {
              text: 'Doy unos pasos lejos y me cubro',
              right: true,
              then: 'Bien. Pocos pasos, lejos de lo que cae, y al suelo.',
            },
          ],
        },
      },
      {
        title: 'Paró. Hora de salir',
        picture: 'quake-exit',
        text: 'Dan la orden de evacuar. Mirá bien antes de caminar.',
        doTip: 'Salí caminando, sin empujar y sin devolverte por tus cosas.',
        dontTip: 'No encendás fuego: puede haber una fuga de gas.',
        activity: {
          kind: 'choose',
          ask: '¿Por dónde salís?',
          options: [
            { text: 'Por el ascensor', right: false, then: 'Se puede trabar con vos adentro.' },
            {
              text: 'Por el pasillo más corto',
              right: false,
              then: 'Hay escombros y un cable suelto.',
            },
            {
              text: 'Por la salida señalada',
              right: true,
              then: 'Bien. Está libre y te lleva al punto de reunión.',
            },
          ],
        },
      },
      {
        title: 'Alguien ocupa ayuda',
        picture: 'quake-help',
        text: 'Una visita en silla de ruedas está a tu lado y hay que salir.',
        doTip: 'Preguntá siempre antes de ayudar.',
        dontTip: 'No dejés sola a una visita.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'La levanto y la cargo',
              right: false,
              then: 'Sin preguntar la podés lastimar, y a vos también.',
            },
            {
              text: 'Le pregunto cómo ayudarle',
              right: true,
              then: 'Bien. Esa persona sabe cómo. Luego siguen el plan de la planta.',
            },
            {
              text: 'Salgo y mando a alguien',
              right: false,
              then: 'Quedaría sola, y puede volver a temblar.',
            },
          ],
        },
      },
      {
        title: 'Falta Marta',
        picture: 'quake-meeting',
        text: 'Ya están en el punto de reunión. Marta no aparece.',
        doTip: 'Quedate en el punto hasta que te autoricen a irte o a entrar.',
        dontTip: 'No te vayás a la casa sin avisar: te van a buscar adentro.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Entro a buscarla',
              right: false,
              then: 'Si hay una réplica, van a faltar dos personas.',
            },
            {
              text: 'Digo quién falta y dónde la vi',
              right: true,
              then: 'Bien. Con el nombre y el lugar, el equipo de rescate sabe dónde buscar.',
            },
            {
              text: 'Espero a que alguien pregunte',
              right: false,
              then: 'Cada minuto cuenta, y quizá solo vos lo sabés.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Está temblando y hay una mesa fuerte. ¿Qué hacés?',
        options: ['Me meto debajo y me sujeto', 'Corro afuera', 'Me paro junto a la ventana'],
        answer: 0,
      },
      {
        text: 'No hay mesa. ¿Cómo te protegés?',
        options: [
          'Me agarro de un estante',
          'Bajo por el ascensor',
          'Me agacho junto a una pared interna y me cubro',
        ],
        answer: 2,
      },
      {
        text: '¿Cuándo evacuás después de un sismo?',
        options: ['Mientras se mueve', 'Cuando pare y den la orden', 'Cuando recoja mis cosas'],
        answer: 1,
      },
      {
        text: 'Ya afuera, ves que falta un compañero. ¿Qué hacés?',
        options: [
          'Digo quién falta y dónde lo vi',
          'Entro a buscarlo',
          'Lo llamo hasta que conteste',
        ],
        answer: 0,
      },
      {
        text: 'Vuelve a temblar cuando vas saliendo. ¿Qué hacés?',
        options: ['Corro más rápido', 'Me devuelvo', 'Me agacho, me cubro y espero'],
        answer: 2,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
