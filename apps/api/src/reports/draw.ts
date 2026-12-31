import { StreamableFile } from '@nestjs/common';
import type { Format } from '@radarepp/schema';
import { drawExcel } from './excel.js';
import { drawPdf } from './pdf.js';
import { fileName, type Report } from './report.js';

const types: Record<Format, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** The answer of a controller that hands over a report. */
export async function drawReport(report: Report, format: Format): Promise<StreamableFile> {
  const file = format === 'pdf' ? await drawPdf(report) : drawExcel(report);
  return new StreamableFile(file, {
    type: types[format],
    disposition: `attachment; filename="${fileName(report)}.${format}"`,
  });
}
