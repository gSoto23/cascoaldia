import { type ImportRow, importRowSchema, type SizeKind, sizeKindSchema } from '@radarepp/schema';
import readSheets from 'read-excel-file/universal-single-thread';

const columns = {
  idNumber: ['cedula', 'numero de cedula', 'identificacion', 'dimex'],
  name: ['nombre completo', 'nombre'],
  position: ['puesto'],
  // The only one files had before: it is the one of the clothes, and gloves went with it.
  size: ['talla'],
  clothes: ['ropa', 'talla de ropa'],
  trousers: ['pantalon', 'talla de pantalon'],
  shoes: ['calzado', 'talla de calzado', 'talla de zapatos'],
  gloves: ['guantes', 'talla de guantes'],
  respirator: ['respirador', 'talla de respirador'],
  emergencyName: ['contacto de emergencia', 'contacto'],
  emergencyPhone: ['telefono de emergencia', 'telefono del contacto'],
} as const;
type Column = keyof typeof columns;
const needed: Column[] = ['idNumber', 'name', 'position'];

const titles: Record<Column, string> = {
  idNumber: 'Cédula',
  name: 'Nombre completo',
  position: 'Puesto',
  size: 'Talla',
  clothes: 'Ropa',
  trousers: 'Pantalón',
  shoes: 'Calzado',
  gloves: 'Guantes',
  respirator: 'Respirador',
  emergencyName: 'Contacto de emergencia',
  emergencyPhone: 'Teléfono de emergencia',
};

const plain = (value: unknown) =>
  (typeof value === 'string' ? value : '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase();

const columnOf = ([first, second]: PropertyKey[]): Column =>
  first === 'sizes'
    ? (second as SizeKind)
    : first !== 'emergency'
      ? (first as Column)
      : second === 'phone'
        ? 'emergencyPhone'
        : 'emergencyName';

/** Reads the first sheet here in the browser: the file itself is never sent. */
export async function readPeople(file: File): Promise<{ rows: ImportRow[]; problems: string[] }> {
  const [sheet] = await readSheets(await file.arrayBuffer());
  const [header = [], ...lines] = sheet?.data ?? [];
  const position = (column: Column) =>
    header.findIndex((title) => (columns[column] as readonly string[]).includes(plain(title)));
  const missing = needed.filter((column) => position(column) < 0);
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
    const [name, phone] = [text('emergencyName'), text('emergencyPhone')];
    const row = importRowSchema.safeParse({
      idNumber: text('idNumber'),
      name: text('name'),
      position: text('position'),
      sizes: Object.fromEntries(
        sizeKindSchema.options.flatMap((kind) => {
          const general = kind === 'clothes' || kind === 'gloves' ? text('size') : '';
          const size = text(kind).trim() || general.trim();
          return size ? [[kind, size]] : [];
        }),
      ),
      emergency: name || phone ? { name, phone } : null,
    });
    if (!row.success) {
      const wrong = new Set(row.error.issues.map((issue) => titles[columnOf(issue.path)]));
      problems.push(`Fila ${number}: revisá ${[...wrong].join(', ')}.`);
      return;
    }
    const twin = seen.get(row.data.idNumber);
    if (twin) problems.push(`Fila ${number}: repite la cédula de la fila ${twin}.`);
    else seen.set(row.data.idNumber, number);
    rows.push(row.data);
  });
  if (rows.length === 0 && problems.length === 0) problems.push('El archivo no tiene personas.');
  if (rows.length > 2000) problems.push('Son más de 2000 personas. Dividí el archivo.');
  return { rows, problems };
}
