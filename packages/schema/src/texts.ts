import type { Requirement, WorkerProblem } from './contractors.js';
import type { EntryReason } from './gate.js';

// What the screens, the gate and the reports say has to be the same.

export const requirementName: Record<Requirement, string> = {
  work_risk: 'Póliza de riesgos del trabajo',
  liability: 'Póliza de responsabilidad civil',
  ccss: 'Patrono al día con la CCSS',
  payroll: 'Planilla de la CCSS',
};

export const problemText: Record<WorkerProblem, string> = {
  work_risk: 'Su empresa no tiene vigente la póliza de riesgos del trabajo.',
  liability: 'Su empresa no tiene vigente la póliza de responsabilidad civil.',
  ccss: 'Su empresa no ha demostrado estar al día con la CCSS.',
  payroll: 'Su empresa no tiene vigente la planilla de la CCSS.',
  not_on_payroll: 'No aparece en la planilla de su empresa.',
  not_started: 'Su autorización todavía no empieza.',
  ended: 'Su autorización terminó.',
};

/** Why someone did not pass. */
const reasons: Record<EntryReason['code'], string> = {
  ...problemText,
  no_permit: 'No tiene autorización para entrar.',
  induction_missing: 'Le falta la inducción.',
  induction_expired: 'Se le venció la inducción.',
  course_missing: 'Le falta el curso',
  course_expired: 'Se le venció el curso',
  no_equipment_chosen: 'Su puesto no tiene equipo elegido.',
  equipment_missing: 'Le falta',
  equipment_expired: 'Se le venció',
  unknown_badge: 'Este carné no está en la lista.',
  other_person: 'No es la persona del carné.',
  not_confirmed: 'El administrador no lo confirmó.',
  equipment_not_seen: 'La cámara no vio',
  equipment_not_confirmed: 'No confirmó que trae',
  face_not_matched: 'La cámara no confirmó que fuera la persona del carné.',
  face_not_checked: 'No se pudo confirmar la cara: falta internet o Amazon no respondió.',
  camera_failed: 'La cámara no pudo revisar.',
  equipment_not_worn: 'No traía puesto',
  let_through: 'El guarda dejó pasar.',
};

export const reasonText = ({ code, name }: EntryReason) =>
  code === 'let_through' && name
    ? `Lo dejó pasar ${name}.`
    : name
      ? `${reasons[code]}: ${name.toLowerCase()}.`
      : reasons[code];

/** Who runs RadarEPP. It is public: the terms and the privacy policy say it. */
export const operator = {
  name: 'GSOTO DE COSTA RICA SA',
  legalId: '3-101-790456',
  whatsapp: '+506 7046-5000',
  email: 'gerardo@radarepp.com',
};
