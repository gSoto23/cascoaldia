import type { LibraryCourse } from '@radarepp/schema';

export const hazards: LibraryCourse = {
  key: 'hazards',
  name: 'Ver el peligro y reportarlo',
  about: 'Para toda persona. La planta agrega por dónde se reporta y quién responde.',
  content: {
    lessons: [
      {
        title: 'Mirá antes de leer',
        picture: 'hazard-hunt',
        text: 'Esta bodega parece normal. Tiene tres peligros.',
        doTip: 'Mirá arriba, al piso, lo que se mueve y lo que tiene energía.',
        dontTip: 'No mirés solo por donde vas a pisar.',
        activity: {
          kind: 'find',
          ask: 'Tocá los tres.',
          marked: false,
          spots: [
            {
              x: 264,
              y: 88,
              size: 38,
              name: 'Caja a medio caer',
              then: 'Arriba. Con un golpe o un temblor cae sobre alguien.',
            },
            {
              x: 180,
              y: 262,
              size: 40,
              name: 'Aceite en el piso',
              then: 'En el piso. Quien venga cargado no lo va a ver.',
            },
            {
              x: 66,
              y: 200,
              size: 34,
              name: 'Cable dañado',
              then: 'Energía. Quien lo toque puede recibir una descarga.',
            },
          ],
        },
      },
      {
        title: 'Otra vez, con los cuatro ojos',
        picture: 'hazard-hunt-two',
        text: 'Arriba, piso, movimiento y energía. Ahora buscá en otra zona.',
        doTip: 'Hacé este repaso cada vez que llegués a un lugar.',
        dontTip: 'No te acostumbrés a lo que está mal.',
        activity: {
          kind: 'find',
          ask: 'Tocá los tres peligros.',
          marked: false,
          spots: [
            {
              x: 62,
              y: 218,
              size: 42,
              name: 'Salida tapada',
              then: 'En una emergencia, esas cajas encierran a todos.',
            },
            {
              x: 224,
              y: 208,
              size: 34,
              name: 'Escalón quebrado',
              then: 'Se quiebra del todo con el peso de una persona.',
            },
            {
              x: 341,
              y: 168,
              size: 42,
              name: 'Protección abierta',
              then: 'Movimiento. Esas piezas atrapan una mano o una manga.',
            },
          ],
        },
      },
      {
        title: '¿Lo arreglo o me alejo?',
        picture: 'hazard-levels',
        text: 'Algunas cosas las podés resolver vos. Otras te pueden lastimar si las tocás.',
        doTip: 'Primero protegé a la gente. Después avisá.',
        dontTip: 'No reparés nada para lo que no estás autorizado.',
        activity: {
          kind: 'sort',
          ask: 'Decidí en cada caso.',
          groups: ['Lo arreglo y aviso', 'Me alejo y aviso'],
          items: [
            {
              text: 'Una caja en el pasillo',
              group: 0,
              then: 'Quitala, si podés hacerlo sin riesgo.',
            },
            {
              text: 'Un cable que echa chispas',
              group: 1,
              then: 'Ni con cinta. Que nadie se acerque.',
            },
            {
              text: 'Un charco de agua limpia',
              group: 0,
              then: 'Señalalo y secalo antes de que alguien resbale.',
            },
            { text: 'Un líquido que no conocés', group: 1, then: 'No lo olás ni lo limpiés.' },
            {
              text: 'Un estante a punto de caer',
              group: 1,
              then: 'Cerrá el paso y no subás a acomodarlo.',
            },
          ],
        },
      },
      {
        title: 'Las chispas',
        picture: 'hazard-cable',
        text: 'Un cable echa chispas junto al pasillo. Viene gente.',
        doTip: 'Quedate cerca, a distancia segura, hasta que llegue quien puede arreglarlo.',
        dontTip: 'No dejés un papel y te vayás.',
        activity: {
          kind: 'order',
          ask: '¿Qué hacés primero, qué después?',
          steps: [
            'Me alejo del cable',
            'Les aviso a los que vienen',
            'Cierro el paso',
            'Llamo a quien está autorizado',
          ],
          then: 'Bien. Primero vos, después los demás, y luego quien lo arregla.',
        },
      },
      {
        title: 'Un reporte que sirve',
        picture: 'hazard-report',
        text: 'Tenés que reportar el aceite del pasillo.',
        doTip: 'Decí qué es, dónde está, a quién puede dañar y qué hiciste.',
        dontTip: 'No escribás solo «está malo».',
        activity: {
          kind: 'choose',
          ask: '¿Cuál reporte ayuda más?',
          options: [
            {
              text: 'Hay un peligro en bodega',
              right: false,
              then: 'Quien lo lea no sabe qué buscar ni dónde.',
            },
            {
              text: 'Hay aceite en el pasillo 3; puse un cono',
              right: true,
              then: 'Bien. Dice qué, dónde y qué hiciste. Lo pueden atender ya.',
            },
            {
              text: 'Alguien botó aceite otra vez',
              right: false,
              then: 'Busca un culpable, pero no dice dónde está.',
            },
          ],
        },
      },
      {
        title: 'No pasó nada… ¿o sí?',
        picture: 'hazard-near',
        text: 'Una caja cayó al lado de tu compañero. No lo tocó, y él se ríe.',
        doTip: 'Reportá también los sustos.',
        dontTip: 'No pensés que otra persona ya avisó.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'La pongo de nuevo en su lugar',
              right: false,
              then: 'La caja puede volver a caer, y otra vez sin aviso.',
            },
            {
              text: 'Me río también, no pasó nada',
              right: false,
              then: 'Por medio metro no fue un golpe en la cabeza.',
            },
            {
              text: 'Aparto a la gente y lo reporto',
              right: true,
              then: 'Bien. Un susto reportado evita el accidente que sigue.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Llegás a una zona nueva. ¿Dónde mirás?',
        options: [
          'Solo al piso',
          'Arriba, al piso, lo que se mueve y la energía',
          'Donde están los demás',
        ],
        answer: 1,
      },
      {
        text: 'Hay un líquido desconocido en el piso. ¿Qué hacés?',
        options: [
          'Me alejo, aviso y cierro el paso',
          'Lo huelo para saber qué es',
          'Lo seco con un trapo',
        ],
        answer: 0,
      },
      {
        text: '¿Cuál reporte sirve más?',
        options: [
          'La escalera está fea',
          'Alguien dañó la escalera',
          'La escalera de bodega tiene quebrado el segundo escalón',
        ],
        answer: 2,
      },
      {
        text: 'Una herramienta cayó cerca de vos y no te golpeó. ¿Lo reportás?',
        options: ['Sí, siempre', 'Solo si me golpea', 'Solo si alguien pregunta'],
        answer: 0,
      },
      {
        text: 'Ves un cable dañado y sabés algo de electricidad. ¿Qué hacés?',
        options: ['Lo tapo con cinta', 'Aviso a quien está autorizado', 'Lo desconecto rápido'],
        answer: 1,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
