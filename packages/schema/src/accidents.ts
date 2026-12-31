import { z } from 'zod';
import { daySchema } from './equipment.js';

/** Working days to tell the INS, from the day it happened (Código de Trabajo, arts. 214 and 221). */
export const INSURER_DAYS = 8;

/** The names of the boxes are the ones of the form of the INS, so the notice is filled as it is. */
export const accidentPlaces = {
  usual: 'En su puesto de siempre',
  inside: 'En otro lugar de la planta',
  street: 'Fuera de la planta, trabajando',
  remote: 'En teletrabajo',
  commute: 'En el trayecto entre la casa y el trabajo',
} as const;
export const accidentForms = {
  fall: 'Se cayó la persona',
  object: 'Le cayó un objeto',
  hit: 'Pisó, chocó o la golpeó un objeto',
  trapped: 'Quedó atrapada por un objeto o entre objetos',
  effort: 'Hizo un esfuerzo excesivo o un falso movimiento',
  temperature: 'Contacto con calor o frío extremos',
  electricity: 'Contacto con corriente eléctrica',
  substance: 'Contacto con sustancias nocivas o radiaciones',
  other: 'Otra',
} as const;
export const accidentAgents = {
  machine: 'Una máquina',
  transport: 'Un medio de transporte',
  device: 'Otro aparato',
  material: 'Un material, una sustancia o una radiación',
  environment: 'El ambiente de trabajo',
  other: 'Otro',
} as const;
export const accidentTraumas = {
  hit: 'Golpe directo',
  wound: 'Herida',
  effort: 'Sobreesfuerzo',
  twist: 'Torcedura',
  other: 'Otra',
} as const;
export const bodyParts = {
  head: 'Cabeza',
  eyes: 'Ojos',
  neck: 'Cuello',
  back: 'Espalda',
  trunk: 'Pecho o abdomen',
  shoulder: 'Hombro',
  arm: 'Brazo',
  hand: 'Mano',
  hip: 'Cadera',
  leg: 'Pierna',
  knee: 'Rodilla',
  foot: 'Pie',
} as const;
export const equipmentUse = {
  yes: 'Sí, todo',
  no: 'No, o le faltaba algo',
  unneeded: 'Esa tarea no lo pide',
} as const;

const oneOf = <T extends object>(names: T) =>
  z.enum(Object.keys(names) as [keyof T & string, ...(keyof T & string)[]]);

const long = z.string().trim().min(3).max(3000);
const optional = (max: number) => z.string().trim().max(max);

export const injurySchema = z.object({
  personId: z.uuid(),
  form: oneOf(accidentForms),
  agent: oneOf(accidentAgents),
  trauma: oneOf(accidentTraumas),
  bodyParts: z.array(oneOf(bodyParts)).min(1).max(12),
  /** Which side, and how it is. */
  detail: optional(1000),
  /** Who gave it, and where the person was taken. */
  firstAid: optional(1000),
  fatal: z.boolean(),
});
export type Injury = z.infer<typeof injurySchema>;

export const accidentInputSchema = z
  .object({
    occurredOn: daySchema,
    occurredAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    /** The hours of that day. */
    shift: optional(100),
    place: oneOf(accidentPlaces),
    where: z.string().trim().min(3).max(300),
    /** From where to where, and if they went another way. Only on the way to work or home. */
    route: optional(500),
    activity: long,
    story: long,
    equipment: oneOf(equipmentUse),
    witnesses: z
      .array(z.object({ name: z.string().trim().min(3).max(120), contact: optional(200) }))
      .max(10),
    /** Null when nobody was hurt: it could have been an accident, and it is studied the same. */
    injury: injurySchema.nullable(),
  })
  .refine(({ place, route }) => place !== 'commute' || route.length > 0);
export type AccidentInput = z.infer<typeof accidentInputSchema>;

export const accidentFollowSchema = z
  .object({
    /** The first day without working, and the day they came back. */
    stoppedOn: daySchema.nullable(),
    returnedOn: daySchema.nullable(),
    reportedOn: daySchema.nullable(),
    caseNumber: optional(60),
  })
  .refine(
    ({ stoppedOn, returnedOn }) => !returnedOn || (stoppedOn !== null && stoppedOn <= returnedOn),
  );
export type AccidentFollow = z.infer<typeof accidentFollowSchema>;

export const accidentStudySchema = z
  .object({
    /** What was done, and what was there, just before. */
    acts: optional(2000),
    conditions: optional(2000),
    /** Why that was possible. */
    roots: long,
    actions: z
      .array(
        z.object({
          what: z.string().trim().min(3).max(500),
          who: z.string().trim().min(3).max(120),
          dueOn: daySchema,
          done: z.boolean(),
        }),
      )
      .min(1)
      .max(20),
  })
  .refine(({ acts, conditions }) => acts.length > 0 || conditions.length > 0);
export type AccidentStudy = z.infer<typeof accidentStudySchema>;

export const accidentVoidSchema = z.object({ reason: z.string().trim().min(3).max(300) });

export const accidentSummarySchema = z.object({
  id: z.uuid(),
  occurredOn: daySchema,
  where: z.string(),
  /** Null when nobody was hurt. */
  person: z.string().nullable(),
  commute: z.boolean(),
  /** What is left to do, by its last day. The one of the INS is only for the people of the plant. */
  insurerDueOn: daySchema.nullable(),
  studied: z.boolean(),
  /** The first day of what was agreed and is not done. */
  actionDueOn: daySchema.nullable(),
  /** Without working today. */
  away: z.boolean(),
  /** Whole days without working, up to today. The day of the accident does not count. */
  lostDays: z.number().int(),
  voided: z.boolean(),
});
export type AccidentSummary = z.infer<typeof accidentSummarySchema>;

export const accidentsSchema = z.object({
  today: daySchema,
  /** Null until there is a day to count from. */
  days: z.number().int().nullable(),
  /** The same, only with those that left someone without working. */
  daysWithoutLeave: z.number().int().nullable(),
  accidents: z.array(accidentSummarySchema),
});
export type Accidents = z.infer<typeof accidentsSchema>;

export const accidentDetailSchema = z.object({
  today: daySchema,
  accident: accidentInputSchema,
  summary: accidentSummarySchema,
  contractor: z.boolean(),
  follow: accidentFollowSchema,
  study: accidentStudySchema.nullable(),
  registeredBy: z.string(),
  registeredOn: daySchema,
  voided: z.object({ by: z.string(), reason: z.string() }).nullable(),
});
export type AccidentDetail = z.infer<typeof accidentDetailSchema>;

/** Of the account, for the notice, and the day to count from before the first one written here. */
export const accidentSettingsSchema = z.object({
  countingFrom: daySchema.nullable(),
  policy: optional(60),
  workplace: optional(300),
  email: optional(200),
  phone: optional(60),
  representative: optional(200),
});
export type AccidentSettings = z.infer<typeof accidentSettingsSchema>;

/** Asked by the INS and not kept here: they are typed for one notice. With the number of the box. */
export const insurerFields = {
  birthday: ['6', 'Fecha de nacimiento'],
  nationality: ['7', 'Nacionalidad'],
  gender: ['8', 'Género al nacer'],
  civil: ['9', 'Estado civil'],
  schooling: ['10', 'Escolaridad'],
  email: ['11', 'Correo de la persona'],
  phone: ['12', 'Teléfono de la persona'],
  residence: ['13', 'Provincia, cantón y distrito donde vive'],
  iban: ['14', 'Cuenta IBAN en colones a su nombre, y el banco'],
  ccss: ['15', 'Número de asegurado de la CCSS'],
  hiredOn: ['21', 'Fecha de ingreso a la empresa'],
  pay: ['23', 'Forma de pago: mensual o no mensual'],
  days: ['24', 'Días que trabaja por semana'],
  salaries: ['25', 'Salario bruto y días pagados de las 3 últimas planillas'],
} as const satisfies Record<string, readonly [string, string]>;
export type InsurerField = keyof typeof insurerFields;

export const insurerInputSchema = z.partialRecord(oneOf(insurerFields), optional(500));
export type InsurerInput = z.infer<typeof insurerInputSchema>;

export const accidentReportSchema = z.enum(['managers', 'full']);
export type AccidentReport = z.infer<typeof accidentReportSchema>;
export const yearSchema = z.string().regex(/^20\d\d$/);
