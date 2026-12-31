import { eq } from 'drizzle-orm';
import { day, type FileList, noted, pathOf, type Topic, yes } from '../copies/topic.js';
import { positions } from '../equipment/positions.js';
import { mediaKey } from './media-key.js';
import {
  courseMedia,
  courses,
  courseVersions,
  inductionAttempts,
  inductionCorrections,
  personCourses,
  positionCourses,
} from './schema.js';

type Version = Pick<typeof courseVersions.$inferSelect, 'audience' | 'number' | 'id'>;

const nameOf = ({ audience }: Pick<Version, 'audience'>, course: string | null) =>
  course ?? (audience === 'contractor' ? 'Inducción de contratistas' : 'Inducción');

const versionPath = (version: Version, course: string | null) =>
  pathOf('cursos', `${nameOf(version, course)} version ${version.number}`, version.id, 'json');

const extensions: Record<string, string> = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' };
const mediaPath = ({ id, type }: { id: string; type: string }) =>
  `cursos/archivos/${id}.${extensions[type] ?? type.split('/')[1] ?? 'bin'}`;

const coursesTopic: Topic = {
  name: 'Cursos',
  tables: ['courses', 'position_courses'],
  columns: [
    ['Curso', 0.35],
    ['En uso', 0.08],
    ['Obligatorio para entrar', 0.18],
    ['De la biblioteca de RadarEPP', 0.22],
    ['Para toda la planta', 0.16],
    ['Puestos', 0.4],
    ['Creado el', 0.12],
  ],
  rows: async (tx, { limit, offset }) => {
    const found = await tx
      .select()
      .from(courses)
      .orderBy(courses.createdAt, courses.id)
      .limit(limit)
      .offset(offset);
    const ofPositions = Map.groupBy(
      await tx
        .select({ courseId: positionCourses.courseId, name: positions.name })
        .from(positionCourses)
        .innerJoin(positions, eq(positions.id, positionCourses.positionId))
        .orderBy(positions.name),
      (one) => one.courseId,
    );
    return found.map((course) => [
      course.name,
      yes(course.active),
      yes(course.required),
      yes(course.library !== null),
      yes(course.everyone),
      (ofPositions.get(course.id) ?? []).map(({ name }) => name).join('\n'),
      day(course.createdAt),
    ]);
  },
};

/** Those of a position are in the courses. */
const givenTopic: Topic = {
  name: 'Cursos dados a una persona',
  tables: ['person_courses'],
  columns: [
    ['Persona', 0.3],
    ['Curso', 0.35],
  ],
  rows: async (tx, { limit, offset }, names) =>
    (
      await tx
        .select({ personId: personCourses.personId, course: courses.name })
        .from(personCourses)
        .innerJoin(courses, eq(courses.id, personCourses.courseId))
        .orderBy(courses.name, personCourses.courseId, personCourses.personId)
        .limit(limit)
        .offset(offset)
    ).map(({ personId, course }) => [names.get(personId) ?? '', course]),
};

const versionsTopic: Topic = {
  name: 'Versiones de los cursos',
  tables: ['course_versions'],
  columns: [
    ['Curso', 0.35],
    ['Versión', 0.1],
    ['Publicó', 0.25],
    ['Fecha', 0.12],
    ['Lecciones y preguntas', 0.7],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select({
          id: courseVersions.id,
          audience: courseVersions.audience,
          number: courseVersions.number,
          publishedBy: courseVersions.publishedBy,
          createdAt: courseVersions.createdAt,
          course: courses.name,
        })
        .from(courseVersions)
        .leftJoin(courses, eq(courses.id, courseVersions.courseId))
        .orderBy(courseVersions.createdAt, courseVersions.id)
        .limit(limit)
        .offset(offset)
    ).map((version) => [
      nameOf(version, version.course),
      version.number,
      version.publishedBy,
      day(version.createdAt),
      versionPath(version, version.course),
    ]),
};

const mediaTopic: Topic = {
  name: 'Videos y audios',
  tables: ['course_media'],
  columns: [
    ['Tipo', 0.1],
    ['Subido el', 0.12],
    ['Tamaño en bytes', 0.16],
    ['Letras pasadas a voz', 0.2],
    ['Archivo', 0.6],
  ],
  rows: async (tx, { limit, offset }) =>
    (
      await tx
        .select()
        .from(courseMedia)
        .orderBy(courseMedia.createdAt, courseMedia.id)
        .limit(limit)
        .offset(offset)
    ).map((media) => [
      media.kind === 'video' ? 'Video' : 'Audio',
      day(media.createdAt),
      media.size,
      media.spoken,
      media.ready ? mediaPath(media) : 'Ya no está',
    ]),
};

const examsTopic: Topic = {
  name: 'Exámenes',
  tables: ['induction_attempts', 'induction_corrections'],
  columns: [
    ['Fecha', 0.12],
    ['Persona', 0.3],
    ['Curso', 0.35],
    ['Versión', 0.1],
    ['Resultado', 0.12],
    ['Respuestas correctas', 0.18],
    ['Lo que respondió', 0.2],
    ['Vale hasta', 0.12],
    ['Nota', 0.4],
  ],
  rows: async (tx, { limit, offset }, names) => {
    const found = await tx
      .select({
        attempt: inductionAttempts,
        audience: courseVersions.audience,
        number: courseVersions.number,
        course: courses.name,
        reason: inductionCorrections.reason,
        correctedBy: inductionCorrections.correctedBy,
      })
      .from(inductionAttempts)
      .innerJoin(courseVersions, eq(courseVersions.id, inductionAttempts.versionId))
      .leftJoin(courses, eq(courses.id, courseVersions.courseId))
      .leftJoin(inductionCorrections, eq(inductionCorrections.attemptId, inductionAttempts.id))
      .orderBy(inductionAttempts.createdAt, inductionAttempts.id)
      .limit(limit)
      .offset(offset);
    return found.map(({ attempt, reason, correctedBy, course, ...version }) => [
      day(attempt.takenOn),
      names.get(attempt.personId) ?? '',
      nameOf(version, course),
      version.number,
      attempt.expiresOn ? 'Aprobó' : 'No aprobó',
      attempt.correct,
      // People count from one.
      attempt.answers.map((answer) => answer + 1).join(', '),
      day(attempt.expiresOn),
      noted(reason, correctedBy),
    ]);
  },
};

export const courseTopics = [coursesTopic, givenTopic, versionsTopic, mediaTopic, examsTopic];

export const courseFiles: FileList = async (tx, companyId) => {
  const media = await tx.select().from(courseMedia).where(eq(courseMedia.ready, true));
  const paths = new Map(media.map((one) => [one.id, mediaPath(one)]));
  const versions = await tx
    .select({ version: courseVersions, course: courses.name })
    .from(courseVersions)
    .leftJoin(courses, eq(courses.id, courseVersions.courseId));
  return [
    ...versions.map(({ version, course }) => ({
      path: versionPath(version, course),
      text: JSON.stringify(
        {
          curso: nameOf(version, course),
          version: version.number,
          archivos: version.content.lessons.flatMap(({ media: used }) =>
            used ? [paths.get(used.id) ?? used.id] : [],
          ),
          contenido: version.content,
        },
        null,
        2,
      ),
    })),
    ...media.map((one) => ({ path: mediaPath(one), key: mediaKey(companyId, one.id) })),
  ];
};
