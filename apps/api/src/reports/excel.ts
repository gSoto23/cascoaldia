import { strToU8, zipSync } from 'fflate';
import type { Cell, Report } from './report.js';

const escape = (text: string) =>
  text
    // XML has no way to write these.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const PLAIN = 0;
const BOLD = 1;
const DATE = 2;

/** Days since the first one a spreadsheet knows. */
const serial = (day: string) => Date.parse(day) / 86_400_000 + 25_569;

function cell(value: Cell, style = PLAIN): string {
  if (typeof value === 'number') return `<c s="${style}"><v>${value}</v></c>`;
  if (typeof value === 'object' && 'day' in value) {
    return `<c s="${DATE}"><v>${serial(value.day)}</v></c>`;
  }
  // Always text, so nothing that someone wrote runs as a formula.
  const text = typeof value === 'object' ? (value.signature ? 'Firmada' : '') : value;
  return `<c s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(text)}</t></is></c>`;
}

const row = (cells: Cell[], style?: number) =>
  `<row>${cells.map((value) => cell(value, style)).join('')}</row>`;

const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const types = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packages = 'http://schemas.openxmlformats.org/package/2006';
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

interface Sheet {
  name: string;
  widths: number[];
  rows: string[];
  /** The titles stay in sight. */
  titled: boolean;
}

const sheetFile = ({ widths, rows, titled }: Sheet) =>
  `${head}<worksheet xmlns="${main}">${
    titled
      ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
      : ''
  }<cols>${widths
    .map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`)
    .join('')}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`;

/** A sheet with the data of the report, and one for each section. */
export function drawExcel(report: Omit<Report, 'brand'>): Buffer {
  const { title, company, made, facts, sections } = report;
  const sheets: Sheet[] = [
    {
      name: 'Datos',
      widths: [28, 70],
      titled: false,
      rows: [
        row([title], BOLD),
        row(['Cuenta', company]),
        ...facts.map((fact) => row(fact)),
        row(['Hecho', made]),
      ],
    },
    ...sections.map(({ title: name, columns, rows }) => ({
      name,
      widths: columns.map(({ width }) => Math.round(width * 110)),
      titled: true,
      rows: [
        row(
          columns.map((column) => column.title),
          BOLD,
        ),
        ...rows.map((cells) => row(cells)),
      ],
    })),
  ];
  const each = (draw: (sheet: Sheet, number: number) => string) =>
    sheets.map((sheet, i) => draw(sheet, i + 1)).join('');
  const files: Record<string, string> = {
    '[Content_Types].xml': `${head}<Types xmlns="${packages}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="${packages}/relationships"><Relationship Id="rId1" Type="${types}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="${main}" xmlns:r="${types}"><sheets>${each(({ name }, n) => `<sheet name="${escape(name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="${packages}/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${types}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${types}/styles" Target="styles.xml"/></Relationships>`,
    // In the order of PLAIN, BOLD and DATE. Format 14 is the short date of each computer.
    'xl/styles.xml': `${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`,
  };
  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = sheetFile(sheet);
  });
  return Buffer.from(
    zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))),
  );
}
