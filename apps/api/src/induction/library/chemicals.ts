import type { LibraryCourse } from '@radarepp/schema';

export const chemicals: LibraryCourse = {
  key: 'chemicals',
  name: 'Químicos: leé la etiqueta',
  about:
    'Para quien usa o tiene cerca productos químicos. La planta agrega su lista de productos y dónde están sus hojas de seguridad.',
  content: {
    lessons: [
      {
        title: 'La botella de la mesa',
        picture: 'chem-bottle',
        text: 'Hay una botella de refresco con un líquido transparente, sin etiqueta.',
        doTip: 'Todo envase lleva su etiqueta, aunque sea por un rato.',
        dontTip: 'Nunca echés un químico en un envase de comida o bebida.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'La huelo para saber qué es',
              right: false,
              then: 'Un solo respiro de algunos químicos te lastima los pulmones.',
            },
            {
              text: 'La boto por el caño',
              right: false,
              then: 'No sabés con qué se va a mezclar ahí abajo.',
            },
            {
              text: 'No la toco y aviso',
              right: true,
              then: 'Bien. Avisales a los demás: alguien la podría beber.',
            },
          ],
        },
      },
      {
        title: 'La etiqueta responde',
        picture: 'chem-label',
        text: 'En diez segundos te dice qué es, qué te hace y cómo protegerte.',
        doTip: 'Leela antes de abrir el envase, cada vez.',
        dontTip: 'No usés un producto si no entendés su etiqueta.',
        activity: {
          kind: 'find',
          ask: 'Tocá cada parte.',
          marked: true,
          spots: [
            {
              x: 304,
              y: 40,
              size: 28,
              name: 'El nombre',
              then: 'Con ese nombre buscás su hoja de seguridad.',
            },
            {
              x: 119,
              y: 113,
              size: 42,
              name: 'El símbolo',
              then: 'Te dice el tipo de daño. Este quema.',
            },
            {
              x: 248,
              y: 112,
              size: 40,
              name: 'La palabra',
              then: 'Peligro es lo más grave. Atención es menos, pero no es inofensivo.',
            },
            {
              x: 318,
              y: 190,
              size: 28,
              name: 'Qué hace y cómo cuidarte',
              then: 'Aquí dice qué equipo ponerte.',
            },
            {
              x: 312,
              y: 236,
              size: 26,
              name: 'El teléfono',
              then: 'El Centro de Intoxicaciones atiende gratis, a toda hora.',
            },
          ],
        },
      },
      {
        title: 'Cuatro símbolos',
        picture: 'chem-symbols',
        text: 'No todos se entienden a la primera. Probá: si fallás, vuelven a salir.',
        doTip: 'Buscá estos símbolos hoy en los productos de tu zona.',
        dontTip: 'Que no huela no quiere decir que no haga daño.',
        activity: {
          kind: 'sort',
          ask: '¿Qué te puede hacer?',
          groups: ['Prende fuego', 'Quema la piel', 'Te enferma o mata'],
          items: [
            {
              text: 'Una llama',
              symbol: 'flame',
              group: 0,
              then: 'Inflamable. Lejos de chispas, calor y cigarros.',
            },
            {
              text: 'Gotas sobre una mano',
              symbol: 'corrosion',
              group: 1,
              then: 'Corrosivo. Quema la piel y los ojos, y come metal.',
            },
            {
              text: 'Una calavera',
              symbol: 'skull',
              group: 2,
              then: 'Tóxico. Un poco basta para matarte.',
            },
            {
              text: 'Una persona con una estrella',
              symbol: 'health',
              group: 2,
              then: 'Daña por dentro y con el tiempo: pulmones, otros órganos o cáncer.',
            },
          ],
        },
      },
      {
        title: 'La mezcla',
        picture: 'chem-mix',
        text: 'Una mancha no sale con cloro. Te proponen agregarle desinfectante ácido.',
        doTip: 'Un producto a la vez. Enjuagá antes de usar otro.',
        dontTip: 'Nunca mezclés cloro con ácido, amoníaco ni otro limpiador.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Los mezclo, limpian más',
              right: false,
              then: 'Sale un gas que quema los pulmones, incluso en segundos.',
            },
            {
              text: 'Los mezclo con la puerta abierta',
              right: false,
              then: 'El gas sale igual, y vos estás encima del balde.',
            },
            {
              text: 'No los mezclo',
              right: true,
              then: 'Bien. Más productos no limpian más: envenenan.',
            },
          ],
        },
      },
      {
        title: 'Te salpicó un ojo',
        picture: 'chem-eye',
        text: 'Arde mucho. Cada segundo que el químico sigue ahí, sigue quemando.',
        doTip: 'Averiguá hoy dónde está el lavaojos más cercano.',
        dontTip: 'No le echés otro producto para neutralizarlo.',
        activity: {
          kind: 'order',
          ask: '¿Qué va primero?',
          steps: [
            'Grito por ayuda mientras voy al agua',
            'Me lavo ya, con el ojo abierto',
            'Sigo al menos quince minutos',
            'Voy al médico con la etiqueta',
          ],
          then: 'Bien. Primero agua, y mucha. La etiqueta la busca otra persona.',
        },
      },
      {
        title: 'El tambor que gotea',
        picture: 'chem-spill',
        text: 'Un tambor derrama algo y no se le ve la etiqueta.',
        doTip: 'Llamá al 9-1-1 si hay alguien afectado.',
        dontTip: 'No entrés al charco, ni con botas.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Lo seco antes de que crezca',
              right: false,
              then: 'No sabés qué es. Te puede quemar o intoxicar.',
            },
            {
              text: 'Me alejo, aviso y cierro el paso',
              right: true,
              then: 'Bien. Lo atiende el equipo capacitado, con su protección.',
            },
            {
              text: 'Le echo cloro para limpiarlo',
              right: false,
              then: 'Puede reaccionar y soltar un gas venenoso.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Encontrás un envase sin etiqueta. ¿Qué hacés?',
        options: ['Lo huelo', 'No lo toco y aviso', 'Lo boto'],
        answer: 1,
      },
      {
        text: 'La etiqueta dice «Atención». ¿Qué significa?',
        options: ['Que también hace daño', 'Que es inofensivo', 'Que está vencido'],
        answer: 0,
      },
      {
        text: '¿Qué pasa si mezclás cloro con un ácido?',
        options: ['Limpia mejor', 'Nada', 'Sale un gas que daña los pulmones'],
        answer: 2,
      },
      {
        text: 'Te salpicó un químico en el ojo. ¿Qué hacés primero?',
        options: ['Me lavo con agua de una vez', 'Busco la hoja de seguridad', 'Me echo gotas'],
        answer: 0,
      },
      {
        text: 'El símbolo muestra gotas que caen sobre una mano. ¿Qué te hace?',
        options: ['Te duerme', 'Te quema la piel y los ojos', 'Se incendia'],
        answer: 1,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
