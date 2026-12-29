import { type ImportRow, importRowSchema } from '@radarepp/schema';
import readSheets from 'read-excel-file/universal-single-thread';

const columns = {
  employeeNumber: ['numero de empleado', 'numero', 'codigo'],
  name: ['nombre completo', 'nombre'],
  position: ['puesto'],
  size: ['talla'],
} as const;
type Column = keyof typeof columns;

const titles: Record<Column, string> = {
  employeeNumber: 'Número de empleado',
  name: 'Nombre completo',
  position: 'Puesto',
  size: 'Talla',
};

const plain = (value: unknown) =>
  (typeof value === 'string' ? value : '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase();

/** Reads the first sheet here in the browser: the file itself is never sent. */
export async function readPeople(file: File): Promise<{ rows: ImportRow[]; problems: string[] }> {
  const [sheet] = await readSheets(await file.arrayBuffer());
  const [header = [], ...lines] = sheet?.data ?? [];
  const position = (column: Column) =>
    header.findIndex((title) => (columns[column] as readonly string[]).includes(plain(title)));
  const missing = (Object.keys(columns) as Column[]).filter((column) => position(column) < 0);
  if (missing.length > 0) {
    return {
      rows: [],
      problems: [
        `En la primera fila falta: ${missing.map((column) => titles[column]).join(', ')}.`,
      ],
    };
  }

  const rows: ImportRow[] = [];
  const problems: string[] = [];
  const seen = new Map<string, number>();
  lines.forEach((line, index) => {
    if (line.every((cell) => cell === null || cell === '')) return;
    // As the spreadsheet numbers them: the titles are row 1.
    const number = index + 2;
    const text = (column: Column) => {
      const cell = line[position(column)];
      return typeof cell === 'string' || typeof cell === 'number' ? String(cell) : '';
    };
    const row = importRowSchema.safeParse({
      employeeNumber: text('employeeNumber'),
      name: text('name'),
      position: text('position'),
      size: text('size'),
    });
    if (!row.success) {
      const wrong = new Set(row.error.issues.map((issue) => titles[issue.path[0] as Column]));
      problems.push(`Fila ${number}: revisá ${[...wrong].join(', ')}.`);
      return;
    }
    const twin = seen.get(row.data.employeeNumber);
    if (twin) problems.push(`Fila ${number}: repite el número de empleado de la fila ${twin}.`);
    else seen.set(row.data.employeeNumber, number);
    rows.push(row.data);
  });
  if (rows.length === 0 && problems.length === 0) problems.push('El archivo no tiene personas.');
  if (rows.length > 2000) problems.push('Son más de 2000 personas. Dividí el archivo.');
  return { rows, problems };
}
