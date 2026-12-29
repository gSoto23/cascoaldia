import type { CourseContent } from '@radarepp/schema';

/** An invented example, to try the system. Each company writes its own; nobody endorses this one. */
export const exampleCourse: CourseContent = {
  lessons: [
    {
      title: 'Tu equipo va primero',
      picture: 'helmet',
      text: 'Antes de entrar te ponés todo el equipo de tu puesto. Si algo te falta o está dañado, no entrés: avisale a la persona encargada.',
      doTip: 'Revisá tu equipo cada mañana.',
      dontTip: 'No entrés con equipo prestado.',
    },
    {
      title: 'Caminá por donde se puede',
      picture: 'vest',
      text: 'Los montacargas no siempre te ven. Usá los pasos marcados en el piso y esperá a que quien maneja te mire antes de cruzar.',
      doTip: 'Buscá la mirada de quien maneja.',
      dontTip: 'No pasés por debajo de una carga.',
    },
    {
      title: 'Las máquinas se respetan',
      picture: 'gloves',
      text: 'Solo opera una máquina quien fue entrenado para hacerlo. Nunca metás las manos en una parte que se mueve, ni para destrabarla.',
      doTip: 'Si se traba, apagala y avisá.',
      dontTip: 'No quités las protecciones.',
    },
    {
      title: 'Si pasa algo',
      picture: 'other',
      text: 'Si alguien se golpea o ves humo, avisá de inmediato. Si suena la alarma, dejá todo y caminá al punto de reunión.',
      doTip: 'Reportá también los sustos sin heridos.',
      dontTip: 'No regresés por tus cosas.',
    },
  ],
  questions: [
    {
      text: 'Llegás y tu casco tiene una rajadura. ¿Qué hacés?',
      options: ['Entro con cuidado', 'No entro y aviso', 'Uso el de otra persona'],
      answer: 1,
    },
    {
      text: '¿Cuándo cruzás frente a un montacargas?',
      options: [
        'Cuando quien maneja ya me vio',
        'Si voy corriendo',
        'Cuando lleva la carga en alto',
      ],
      answer: 0,
    },
    {
      text: 'Una máquina se traba. ¿Qué es lo primero?',
      options: ['Meter la mano rápido', 'Quitarle la protección', 'Apagarla y avisar'],
      answer: 2,
    },
    {
      text: 'Suena la alarma y tu bolso está en el casillero.',
      options: ['Voy por el bolso', 'Camino al punto de reunión', 'Espero a ver qué pasa'],
      answer: 1,
    },
  ],
  minCorrect: 3,
  validDays: 365,
};
