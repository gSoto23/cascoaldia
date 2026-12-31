import PDFDocument from 'pdfkit';
import { type Cell, type Report, type Section, written } from './report.js';

const INK = '#12261f';
const GRAY = '#4a5b55';
const LINE = '#dfe6e3';
const MARGIN = 42;
/** Between two columns. */
const GAP = 8;
const PHOTO = 110;
const SIGNATURE = { width: 84, height: 28 };

/** The letters of the standard fonts. Anything else, like an emoji, would come out as noise. */
export const known = (text: string) =>
  text.normalize('NFC').replace(/[^\n\u0020-\u007e\u00a0-\u00ff–—‘’“”•…]/gu, '?');

const words = (cell: Cell): string => {
  if (typeof cell === 'number') return String(cell);
  if (typeof cell === 'string') return known(cell);
  return 'day' in cell ? written(cell.day) : '';
};

/** The whole file, once the document ends. */
export function collect(doc: PDFKit.PDFDocument): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    doc.on('error', reject);
  });
}

/** Letter size, as offices here print. */
export function drawPdf(report: Report): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'LETTER',
    margin: MARGIN,
    bufferPages: true,
    info: { Title: `${report.title}: ${report.about}`, Author: 'RadarEPP' },
  });
  const done = collect(doc);
  const width = doc.page.width - MARGIN * 2;
  // Leaves room for the number of the page.
  const bottom = doc.page.height - MARGIN - 18;

  doc.font('Helvetica').fontSize(10).fillColor(GRAY).text(known(report.company));
  doc.font('Helvetica-Bold').fontSize(22).fillColor(INK).text(known(report.title));
  doc.font('Helvetica').fontSize(9).fillColor(GRAY).text(known(report.made)).moveDown(1);
  for (const [name, value] of report.facts) {
    const y = doc.y;
    doc.font('Helvetica').fontSize(10).fillColor(GRAY).text(name, MARGIN, y, { width: 130 });
    const after = doc.y;
    doc
      .font('Helvetica-Bold')
      .fillColor(INK)
      .text(known(value), MARGIN + 140, y, { width: width - 140 });
    doc.y = Math.max(after, doc.y) + 3;
  }
  if (report.photos?.length) {
    const top = doc.y + 10;
    report.photos.forEach((photo, i) => {
      doc.image(photo, MARGIN + i * (PHOTO + GAP), top, { fit: [PHOTO, PHOTO] });
    });
    doc.y = top + PHOTO;
  }
  for (const section of report.sections) drawSection(section);

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    // Writing under the margin would open another page.
    doc.page.margins.bottom = 0;
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(GRAY)
      .text(known(`${report.title}: ${report.about}`), MARGIN, bottom + 14, {
        width: width - 100,
        height: 10,
        ellipsis: true,
      })
      .text(`Página ${page + 1} de ${count}`, MARGIN, bottom + 14, { width, align: 'right' });
  }
  doc.end();
  return done;

  function drawSection({ title, columns, rows }: Section) {
    const total = columns.reduce((sum, column) => sum + column.width, 0);
    const widths = columns.map((column) => (column.width / total) * width);
    const at = widths.map((_, i) => MARGIN + widths.slice(0, i).reduce((sum, one) => sum + one, 0));

    const heads = () => {
      drawRow(
        columns.map((column) => column.title),
        'Helvetica-Bold',
        GRAY,
      );
    };
    // A title never stays alone at the end of a page.
    if (doc.y + 90 > bottom) doc.addPage();
    doc
      .moveDown(1.2)
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(INK)
      .text(title, MARGIN, doc.y, { width })
      .moveDown(0.4);
    if (rows.length === 0) {
      doc.font('Helvetica').fontSize(9).fillColor(GRAY).text('No hay nada registrado.');
      return;
    }
    heads();
    for (const cells of rows) drawRow(cells, 'Helvetica', INK, heads);

    function drawRow(cells: Cell[], font: string, color: string, onNewPage?: () => void) {
      doc.font(font).fontSize(9);
      const texts = cells.map(words);
      const heights = cells.map((cell, i) =>
        typeof cell === 'object' && 'signature' in cell && cell.signature
          ? SIGNATURE.height
          : doc.heightOfString(texts[i] ?? '', { width: (widths[i] ?? 0) - GAP }),
      );
      const height = Math.max(...heights) + 9;
      if (doc.y + height > bottom && onNewPage) {
        doc.addPage();
        onNewPage();
        doc.font(font).fontSize(9);
      }
      const y = doc.y;
      doc
        .moveTo(MARGIN, y)
        .lineTo(MARGIN + width, y)
        .lineWidth(0.6)
        .stroke(LINE);
      doc.fillColor(color);
      cells.forEach((cell, i) => {
        if (typeof cell === 'object' && 'signature' in cell && cell.signature) {
          doc.image(cell.signature, at[i] ?? 0, y + 4, {
            fit: [SIGNATURE.width, SIGNATURE.height],
          });
        } else {
          doc.text(texts[i] ?? '', at[i] ?? 0, y + 5, { width: (widths[i] ?? 0) - GAP });
        }
      });
      doc.x = MARGIN;
      doc.y = y + height;
    }
  }
}
