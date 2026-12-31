import { logo } from '@radarepp/schema';
import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';
import { encode } from 'uqr';
import { collect, known } from './pdf.js';
import type { PrintedBrand } from './report.js';

export interface Poster {
  company: string;
  brand: PrintedBrand;
  /** Where the code takes them. */
  address: string;
}

const LIME = '#d3f91d';
const LIME_SHADE = '#aed400';
const INK = '#12261f';
const GRAY = '#4a5b55';
const BLUE = '#1557d6';
const GREEN = '#0b7d45';
const SILVER = '#c9d2d1';
const TAPE = '#eef2f1';

const font = (weight: 500 | 700) =>
  fileURLToPath(
    import.meta.resolve(
      `@fontsource/familjen-grotesk/files/familjen-grotesk-latin-${weight}-normal.woff`,
    ),
  );
const [MEDIUM, BOLD] = [font(500), font(700)];

const MARGIN = 42;
/** Where the floor is: under it, everything is white. */
const FLOOR = 584;
const CODE = { x: 306, y: 402, size: 252 };

const steps = [
  'Escaneá el código con tu celular.',
  'Escribí tu cédula.',
  'Mostrá tu carné y hacé tus cursos.',
];

/** The worker of the screens, with a helmet and a vest. Light comes from the left. */
const worker = [
  ['M78 232h84l4 138h-36l-10-92-10 92H74z', '#24403a'],
  ['M120 232h42l4 138h-36l-10-92z', '#1a302b'],
  ['M70 360h42v30H54q0-16 16-20z', '#7a4a21'],
  ['M128 360h42v10q16 4 16 20h-58z', '#5f3817'],
  ['M50 388h62v7H50zM128 388h62v7h-62z', INK],
  ['M66 126q-26 6-30 40l-8 62h30l12-50z', '#2e5a78'],
  ['M174 126q26 6 30 40l8 62h-30l-12-50z', '#234a65'],
  ['M66 126q30-14 54-14v128H72z', '#2e5a78'],
  ['M174 126q-30-14-54-14v128h48z', '#234a65'],
  ['M29 222h28v24a14 14 0 0 1-28 0z', '#f08a24'],
  ['M183 222h28v24a14 14 0 0 1-28 0z', '#cf6d10'],
  ['M106 92h28v24q-14 14-28 0z', '#9b6745'],
  ['M85 77a7 7 0 1 0 14 0a7 7 0 1 0-14 0z', '#b9815c'],
  ['M141 77a7 7 0 1 0 14 0a7 7 0 1 0-14 0z', '#9b6745'],
  ['M92 58h56v24q0 26-28 26T92 82z', '#b9815c'],
  ['M120 58h28v24q0 26-28 26z', '#9b6745'],
  ['M66 128q14-9 26-11l28 34 28-34q12 2 26 11l-6 112H72z', '#ff7a1a'],
  ['M120 151l28-34q12 2 26 11l-6 112h-48z', '#e06209'],
  ['M69 178h102l-1 17H70zM71 212h98l-1 17H72z', TAPE],
  ['M120 178h51l-1 17h-50zM120 212h49l-1 17h-48z', SILVER],
  ['M92 69h56v6q0 11-12 11-10 0-13-8h-6q-3 8-13 8-12 0-12-11z', '#1b3b4a'],
  ['M84 58q0-40 36-40t36 40z', '#ffffff'],
  ['M120 18q36 0 36 40h-36z', SILVER],
  ['M113 14h14v32h-14z', TAPE],
  ['M76 56h88q4 0 4 5t-4 5H76q-4 0-4-5t4-5z', '#ffffff'],
  ['M120 56h44q4 0 4 5t-4 5h-44z', SILVER],
] as const;

/** One letter page for the wall, with the code that takes the workers to their profile. */
export function drawPoster({ company, brand, address }: Poster): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'LETTER',
    margin: 0,
    info: { Title: known(`RadarEPP: ${company}`), Author: 'RadarEPP' },
  });
  const done = collect(doc);
  const { width, height } = doc.page;

  drawWall();
  drawCompany();
  doc
    .font(BOLD, 56)
    .fillColor(INK)
    .text('Tu carné y tus cursos, en tu celular', MARGIN, 100, {
      width: width - MARGIN * 2,
      characterSpacing: -2.4,
      lineGap: -12,
    });
  drawWorker();
  drawPhone();
  drawCode();
  drawSteps();
  drawMaker();
  doc.end();
  return done;

  /** Lime, the rings of a radar around the code, and the tape of a vest. */
  function drawWall() {
    doc.rect(0, 0, width, height).fill('#ffffff');
    doc.save().rect(0, 0, width, FLOOR).clip();
    doc.rect(0, 0, width, FLOOR).fill(LIME);
    doc.lineWidth(13);
    for (const radius of [186, 236, 286, 336]) {
      doc.circle(CODE.x, CODE.y, radius).strokeOpacity(0.45).stroke(LIME_SHADE);
    }
    doc.strokeOpacity(1).restore();
    doc.save().rect(0, FLOOR, width, 26).clip().rect(0, FLOOR, width, 26).fill(TAPE);
    for (let x = -30; x < width; x += 22) {
      doc.path(`M${x} ${FLOOR + 26}l13-26h11l-13 26z`).fill(SILVER);
    }
    doc.restore();
  }

  /** The poster is of the plant: its logo on white, as it was made, or its name. */
  function drawCompany() {
    if (!brand.logo) {
      doc
        .font(BOLD, 24)
        .fillColor(INK)
        .text(known(company), MARGIN, 40, {
          width: width - MARGIN * 2,
          height: 30,
          ellipsis: true,
        });
      return;
    }
    // A PNG says its size here.
    const [across, down] = [brand.logo.readUInt32BE(16), brand.logo.readUInt32BE(20)];
    const scale = Math.min(190 / across, 40 / down);
    const [wide, high] = [across * scale, down * scale];
    doc.roundedRect(MARGIN, 28, wide + 24, 56, 14).fill('#ffffff');
    doc.image(brand.logo, MARGIN + 12, 28 + (56 - high) / 2, { width: wide });
  }

  /** Small, in the corner. */
  function drawMaker() {
    doc
      .save()
      .translate(width - MARGIN - 82, 738)
      .scale(0.13);
    doc.path(logo.rings).fill(GRAY).path(logo.beam).fill(GRAY).restore();
    doc
      .font(MEDIUM, 11)
      .fillColor(GRAY)
      .text('RadarEPP', width - MARGIN - 64, 737.5, {
        lineBreak: false,
      });
  }

  function drawWorker() {
    doc
      .save()
      .translate(14, FLOOR - 261)
      .scale(0.66);
    for (const [path, color] of worker) doc.path(path).fill(color);
    doc.restore();
  }

  /** With a badge on its screen. */
  function drawPhone() {
    doc.save().translate(462, 366);
    doc.roundedRect(0, 0, 112, 204, 18).fill(INK);
    doc.roundedRect(7, 7, 98, 190, 12).fill('#ffffff');
    doc.save().roundedRect(7, 7, 98, 190, 12).clip().rect(7, 7, 98, 62).fill(LIME).restore();
    doc.circle(56, 64, 25).fill('#ffffff').circle(56, 64, 21).fill(SILVER);
    doc.save().circle(56, 64, 21).clip().translate(23, 38).scale(0.275);
    for (const [path, color] of worker) doc.path(path).fill(color);
    doc.restore();
    doc.roundedRect(26, 98, 60, 7, 3.5).fill(INK).roundedRect(36, 111, 40, 5, 2.5).fill(SILVER);
    doc.roundedRect(34, 134, 44, 44, 11).fill(GREEN);
    doc.lineWidth(6).lineCap('round').lineJoin('round');
    doc.path('M45 157l8 8 14-17').stroke('#ffffff').restore();
  }

  function drawCode() {
    const { x, y, size } = CODE;
    const { data } = encode(address, { ecc: 'M', border: 0 });
    // The empty border that a camera needs is four squares wide.
    const square = size / (data.length + 8);
    const [left, top] = [x - size / 2, y - size / 2];
    doc.roundedRect(left - 10, top - 10, size + 20, size + 20, 34).fill(INK);
    doc.roundedRect(left, top, size, size, 24).fill('#ffffff');
    data.forEach((row, i) => {
      row.forEach((dark, j) => {
        if (dark) doc.rect(left + (j + 4) * square, top + (i + 4) * square, square, square);
      });
    });
    // All at once, so no white line shows between two squares.
    doc.fill('#000000');
  }

  function drawSteps() {
    const column = (width - MARGIN * 2) / steps.length;
    steps.forEach((step, i) => {
      const x = MARGIN + column * i;
      doc.circle(x + 17, 651, 17).fill(BLUE);
      doc
        .font(BOLD, 20)
        .fillColor('#ffffff')
        .text(String(i + 1), x, 637.5, { width: 34, align: 'center' });
      doc
        .font(BOLD, 16)
        .fillColor(INK)
        .text(step, x + 43, 632, { width: column - 55, lineGap: -2 });
    });
    const area = { width: width - MARGIN * 2 };
    doc.font(BOLD, 15).text('¿Es tu primera vez?', MARGIN, 712, { ...area, continued: true });
    doc.font(MEDIUM, 15).text(' Ahí mismo creás tu PIN con tu cédula.');
    doc
      .font(MEDIUM, 11)
      .fillColor(GRAY)
      .text(`También podés entrar a ${address.replace(/^https?:\/\//, '')}`, MARGIN, 738, {
        ...area,
        link: address,
      });
  }
}
