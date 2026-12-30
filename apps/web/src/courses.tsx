import { expiration, isMissing, type Person } from '@radarepp/schema';
import { ExpirationSign, ExpirationText } from './expiration.js';
import { Sign } from './signs.js';

type Assigned = Pick<Person['courses'][number], 'name' | 'required' | 'expiresOn'>;

interface SignProps {
  course: Assigned;
  today: string;
  size: number;
  /** When no text next to the sign says which one it is. */
  named?: boolean;
}

/** Red is only for what stops someone. The others are something to do. */
export function CourseSign({ course, today, size, named }: SignProps) {
  if (!course.required && isMissing(course, today)) {
    const text = named ? `${course.name}: por hacer` : 'Por hacer';
    return <Sign tone="do" show="document" size={size} label={text} />;
  }
  return (
    <ExpirationSign
      expiresOn={course.expiresOn}
      today={today}
      size={size}
      missing="Sin hacer"
      {...(named ? { name: course.name } : {})}
    />
  );
}

export function CourseText({ course, today }: { course: Assigned; today: string }) {
  if (!course.required && !course.expiresOn) return <small>Por hacer</small>;
  return <ExpirationText expiresOn={course.expiresOn} today={today} missing="Sin hacer" />;
}

/** The one that matters most, for a column with a single sign. */
export function worstCourse(person: Person, today: string) {
  const rank = (course: Assigned) => {
    if (isMissing(course, today)) return course.required ? 0 : 2;
    return expiration(course.expiresOn, today) === 'soon' ? 1 : 3;
  };
  return [...person.courses].sort((a, b) => rank(a) - rank(b))[0];
}
