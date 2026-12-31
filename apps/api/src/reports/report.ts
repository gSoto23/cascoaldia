/** A day sorts as a date in a spreadsheet, and a signature is drawn in a PDF. */
export type Cell = string | number | { day: string } | { signature: Buffer | null };

/** Of the account. Only the PDF shows it. */
export interface PrintedBrand {
  color: string | null;
  /** PNG on white. */
  logo: Buffer | null;
}

export interface Section {
  title: string;
  /** `width` is a share of the page. */
  columns: { title: string; width: number }[];
  rows: Cell[][];
}

/** Written once, and drawn as a PDF or as a spreadsheet. */
export interface Report {
  title: string;
  /** What it is about, for the name of the file. */
  about: string;
  company: string;
  brand: PrintedBrand;
  /** When it was made, and by whom. */
  made: string;
  facts: [string, string][];
  /** JPEG. Only the PDF shows them. */
  photos?: Buffer[];
  sections: Section[];
}

/** `29 dic 2026` */
export const written = (day: string) =>
  new Intl.DateTimeFormat('es-CR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.parse(day));

/** `historial-luis-araya` */
export const fileName = ({ title, about }: Pick<Report, 'title' | 'about'>) =>
  `${title} ${about}`
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
