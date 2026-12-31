import type { LibraryCourse } from '@radarepp/schema';

export const machines: LibraryCourse = {
  key: 'machines',
  name: 'Máquinas: las manos afuera',
  about:
    'Para quien trabaja en una máquina o cerca de una. No autoriza a operarla, repararla ni bloquearla.',
  content: {
    lessons: [
      {
        title: 'Es solo un segundo',
        picture: 'machine-jam',
        text: 'La banda se atascó. Ves la caja trabada y tu mano cabe perfecto.',
        doTip: 'Pará, manos afuera y llamá a quien está autorizado.',
        dontTip: 'No metás la mano ni una varilla.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'La saco rápido con la mano',
              right: false,
              then: 'Al soltarse, la banda arranca de golpe con tu mano adentro.',
            },
            {
              text: 'La empujo con una varilla',
              right: false,
              then: 'La banda jala la varilla, y la varilla jala tu brazo.',
            },
            {
              text: 'Paro la banda y llamo',
              right: true,
              then: 'Bien. Quien está autorizado le corta la energía antes de tocarla.',
            },
          ],
        },
      },
      {
        title: '¿Dónde muerde?',
        picture: 'machine-points',
        text: 'Una pieza lenta y lisa también atrapa. Mirá esta máquina sin su protección.',
        doTip: 'Pelo recogido, ropa ajustada y sin anillos.',
        dontTip: 'No confiés en que vas a quitar la mano a tiempo.',
        activity: {
          kind: 'find',
          ask: 'Tocá los cuatro puntos que lastiman.',
          marked: false,
          spots: [
            {
              x: 104,
              y: 140,
              size: 40,
              name: 'Dos rodillos',
              then: 'Jalan hacia adentro lo que toquen: tela, guante o dedos.',
            },
            {
              x: 202,
              y: 130,
              size: 36,
              name: 'La cuchilla',
              then: 'Corta. Puede seguir moviéndose después de apagarla.',
            },
            {
              x: 288,
              y: 136,
              size: 42,
              name: 'La faja y la polea',
              then: 'Atrapan justo donde la faja entra en la rueda.',
            },
            {
              x: 208,
              y: 222,
              size: 34,
              name: 'El eje que gira',
              then: 'Enrolla una manga o el pelo en un instante.',
            },
          ],
        },
      },
      {
        title: 'Algo está mal aquí',
        picture: 'machine-guard',
        text: 'Empezás tu turno. La máquina funciona, pero alguien la dejó distinta.',
        doTip: 'Revisá las protecciones antes de arrancar.',
        dontTip: 'No improvisés una protección con cartón.',
        activity: {
          kind: 'find',
          ask: 'Encontrá las tres señales de peligro.',
          marked: false,
          spots: [
            {
              x: 217,
              y: 126,
              size: 50,
              name: 'Engranajes a la vista',
              then: 'Falta la protección. Así no se arranca.',
            },
            {
              x: 312,
              y: 107,
              size: 32,
              name: 'Sensor con cinta',
              then: 'Lo engañaron para que la máquina no se detenga.',
            },
            {
              x: 372,
              y: 205,
              size: 40,
              name: 'La protección en el suelo',
              then: 'La quitaron y no la devolvieron. Avisá.',
            },
          ],
        },
      },
      {
        title: '¿Quién puede hacerlo?',
        picture: 'machine-who',
        text: 'Conocer bien una máquina no es lo mismo que estar autorizado.',
        doTip: 'Preguntá qué tareas tenés autorizadas vos.',
        dontTip: 'No le hagás el favor a nadie saltándote esto.',
        activity: {
          kind: 'sort',
          ask: 'Decidí en cada caso.',
          groups: ['Yo', 'Solo alguien autorizado'],
          items: [
            {
              text: 'Apretar el paro de emergencia',
              group: 0,
              then: 'Siempre. Si hay peligro, no pidás permiso.',
            },
            {
              text: 'Quitar la protección para limpiar',
              group: 1,
              then: 'Primero hay que cortarle la energía.',
            },
            {
              text: 'Avisar que suena raro',
              group: 0,
              then: 'Vos la oís todos los días. Nadie lo nota antes.',
            },
            {
              text: 'Engrasarla mientras se mueve',
              group: 1,
              then: 'En movimiento no se hace. Eso lo planea mantenimiento.',
            },
          ],
        },
      },
      {
        title: 'Parada no es lo mismo que segura',
        picture: 'machine-stop',
        text: 'Apretaste el paro de emergencia y todo quedó quieto.',
        doTip: 'Tratala como si fuera a arrancar en cualquier momento.',
        dontTip: 'No metás las manos solo porque está quieta.',
        activity: {
          kind: 'choose',
          ask: '¿Ya podés meter la mano?',
          options: [
            {
              text: 'Sí, está apagada',
              right: false,
              then: 'Sigue conectada. Alguien la puede arrancar.',
            },
            {
              text: 'Sí, si alguien cuida el botón',
              right: false,
              then: 'Quedan resortes, aire o peso que se sueltan solos.',
            },
            {
              text: 'No, hasta que la bloqueen',
              right: true,
              then: 'Bien. El botón la detiene, pero no le quita la energía.',
            },
          ],
        },
      },
      {
        title: 'El candado de otro',
        picture: 'machine-lock',
        text: 'La máquina tiene un candado. Falta poco para salir y la producción espera.',
        doTip: 'Hablá con tu jefatura y esperá.',
        dontTip: 'Nunca cortés un candado ni probés el arranque.',
        activity: {
          kind: 'choose',
          ask: '¿Qué hacés?',
          options: [
            {
              text: 'Busco cómo quitarlo',
              right: false,
              then: 'Puede haber alguien adentro. Ese candado es su vida.',
            },
            {
              text: 'Pruebo si arranca',
              right: false,
              then: 'Si arranca, puede matar a quien la está reparando.',
            },
            {
              text: 'Lo dejo y aviso',
              right: true,
              then: 'Bien. Solo quien puso el candado lo quita.',
            },
          ],
        },
      },
    ],
    questions: [
      {
        text: 'Se atasca la máquina. ¿Qué hacés?',
        options: [
          'La paro y llamo a quien está autorizado',
          'Meto la mano rápido',
          'Uso una varilla',
        ],
        answer: 0,
      },
      {
        text: 'Falta una protección y tenés que producir. ¿Qué hacés?',
        options: ['Trabajo con cuidado', 'Pongo un cartón', 'No la arranco y aviso'],
        answer: 2,
      },
      {
        text: 'Apretaste el paro de emergencia. ¿Es seguro meter la mano?',
        options: ['Sí', 'No, todavía tiene energía', 'Solo con guantes'],
        answer: 1,
      },
      {
        text: 'Hay un candado puesto por otra persona. ¿Quién lo quita?',
        options: ['Quien lo puso', 'El que tenga prisa', 'Cualquiera con la llave'],
        answer: 0,
      },
      {
        text: '¿Qué es peligroso cerca de un eje que gira?',
        options: ['El pelo corto', 'La ropa ajustada', 'Una manga suelta'],
        answer: 2,
      },
    ],
    minCorrect: 4,
    validDays: 365,
  },
};
