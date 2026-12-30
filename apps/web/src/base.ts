import { slugSchema } from '@radarepp/schema';

const [, first = ''] = location.pathname.split('/');

/** `/planta-ejemplo` inside that account. Empty in the screens of the platform. */
export const base = slugSchema.safeParse(first).success ? `/${first.toLowerCase()}` : '';

/** The whole address of a screen, to share it. */
export const addressAt = (path: string) => location.origin + base + path;
