import { type ReportCell, type ReportDto } from '@financepilot/contracts';
import { formatMoney, Money } from '@financepilot/money';
import ExcelJS from 'exceljs';
import { sanitizeText } from '../../exports/domain/spreadsheet';
import { formatDate } from '../reports.service';

type Locale = 'fr' | 'en' | 'ar';
const numberLocale = (locale: Locale) => (locale === 'ar' ? 'ar-MA' : locale);

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
}

/** Texte affiché d'une cellule (PDF et aperçu) : montants et pourcentages selon la langue. */
export function displayCell(cell: ReportCell, currency: string, locale: Locale): string {
  if (cell.value === null) return '—';
  switch (cell.kind) {
    case 'text':
      return cell.value;
    case 'amount':
      return formatMoney(Money.of(cell.value, currency), numberLocale(locale));
    case 'ratio':
      return new Intl.NumberFormat(numberLocale(locale), {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(Number(cell.value));
    case 'date':
      return formatDate(cell.value, locale);
    case 'integer':
      return new Intl.NumberFormat(numberLocale(locale)).format(cell.value);
  }
}

/** Document HTML autonome du rapport (aucune ressource externe), mis en page pour l'A4. */
export function reportHtml(report: ReportDto, locale: Locale): string {
  const rtl = locale === 'ar';
  // Première colonne : libellé ; les suivantes, alignées en fin de cellule (montants, « données insuffisantes »…).
  const cell = (c: ReportCell, index: number) => {
    const tag = index === 0 ? 'th' : 'td';
    const end = index > 0 && c.kind !== 'date';
    return `<${tag} class="${end ? 'num' : ''}">${escapeHtml(displayCell(c, report.currency, locale))}</${tag}>`;
  };
  const sections = report.sections
    .map(
      (s) => `
    <section>
      <h2>${escapeHtml(s.title)}</h2>
      <table>
        <thead><tr>${s.columns.map((c, i) => `<th class="${i === 0 ? '' : 'num'}">${escapeHtml(c)}</th>`).join('')}</tr></thead>
        <tbody>${s.rows.map((r) => `<tr>${r.map((c, i) => (i === 0 ? cell(c, 0).replace('<th', '<th scope="row"') : cell(c, i))).join('')}</tr>`).join('')}</tbody>
        ${s.total ? `<tfoot><tr>${s.total.map((c, i) => cell(c, i).replace('<th', '<td').replace('</th>', '</td>')).join('')}</tr></tfoot>` : ''}
      </table>
    </section>`,
    )
    .join('');
  return `<!doctype html>
<html lang="${locale}" dir="${rtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(report.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: 'DejaVu Sans', 'Noto Sans Arabic', system-ui, sans-serif; color: #1a1f2e; font-size: 10px; margin: 0; }
  header { border-bottom: 2px solid #1d4ed8; padding-bottom: 8px; margin-bottom: 14px; }
  .org { font-size: 11px; color: #4b5563; }
  h1 { font-size: 18px; margin: 2px 0 6px; }
  .meta { display: flex; gap: 18px; flex-wrap: wrap; color: #4b5563; }
  .meta b { color: #1a1f2e; }
  h2 { font-size: 12px; margin: 16px 0 6px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 4px 6px; border-bottom: 1px solid #e5e7eb; text-align: start; vertical-align: top; }
  thead th { background: #f3f4f6; font-size: 9px; text-transform: uppercase; color: #4b5563; }
  tbody th { font-weight: normal; }
  tfoot td { font-weight: bold; border-top: 1.5px solid #1a1f2e; }
  .num { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
  tr { break-inside: avoid; }
  .notes { margin-top: 16px; color: #4b5563; font-size: 9px; }
  .notes p { margin: 2px 0; }
</style>
</head>
<body>
  <header>
    <div class="org">${escapeHtml(report.organization)}</div>
    <h1>${escapeHtml(report.title)}</h1>
    <div class="meta">
      <span>${escapeHtml(report.periodLabel)}</span>
      <span><b>${escapeHtml(report.currency)}</b></span>
      <span>${escapeHtml(report.generatedAt)}</span>
    </div>
  </header>
  ${sections}
  <div class="notes">${report.notes.map((n) => `<p>${escapeHtml(n)}</p>`).join('')}</div>
</body>
</html>`;
}

function rawValue(cell: ReportCell): string {
  if (cell.value === null) return '';
  return cell.kind === 'text' ? sanitizeText(cell.value) : String(cell.value);
}

const csvField = (value: string) =>
  /[";\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/** CSV « ; » UTF-8 avec BOM : en-tête du rapport, puis chaque section séparée par une ligne vide. */
export function reportCsv(report: ReportDto): Buffer {
  const line = (values: string[]) => values.map(csvField).join(';');
  const lines = [
    line([sanitizeText(report.title)]),
    line([sanitizeText(report.organization)]),
    line([sanitizeText(report.periodLabel), report.currency, sanitizeText(report.generatedAt)]),
    '',
  ];
  for (const section of report.sections) {
    lines.push(line([sanitizeText(section.title)]), line(section.columns.map(sanitizeText)));
    for (const row of section.rows) lines.push(line(row.map(rawValue)));
    if (section.total) lines.push(line(section.total.map(rawValue)));
    lines.push('');
  }
  for (const note of report.notes) lines.push(line([sanitizeText(note)]));
  return Buffer.from(`${String.fromCharCode(0xfeff)}${lines.join('\r\n')}\r\n`, 'utf8');
}

/** Classeur XLSX : une feuille par section (nombres, dates et pourcentages typés) et une feuille d'informations. */
export async function reportXlsx(report: ReportDto, locale: Locale): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinancePilot';
  const rtl = locale === 'ar';
  const used = new Set<string>();
  report.sections.forEach((section, index) => {
    let name =
      sanitizeText(section.title)
        .replace(/[\\/?*[\]:]/g, ' ')
        .slice(0, 28) || `Section ${String(index + 1)}`;
    while (used.has(name)) name = `${name.slice(0, 26)} ${String(index + 1)}`;
    used.add(name);
    const sheet = workbook.addWorksheet(name, {
      views: [{ rightToLeft: rtl, state: 'frozen', ySplit: 1 }],
    });
    sheet.addRow(section.columns.map(sanitizeText)).font = { bold: true };
    const add = (row: ReportCell[], bold = false) => {
      const added = sheet.addRow(
        row.map((c) => {
          if (c.value === null) return null;
          switch (c.kind) {
            case 'text':
              return sanitizeText(c.value);
            // Affichage tableur : la valeur exacte reste dans le CSV et l'application.
            case 'amount':
            case 'ratio':
              return Number(c.value);
            case 'date':
              return new Date(`${c.value}T00:00:00Z`);
            case 'integer':
              return c.value;
          }
        }),
      );
      row.forEach((c, i) => {
        const target = added.getCell(i + 1);
        if (c.kind === 'amount') target.numFmt = '#,##0.00';
        if (c.kind === 'ratio') target.numFmt = '0.0%';
        if (c.kind === 'date') target.numFmt = 'dd/mm/yyyy';
      });
      if (bold) added.font = { bold: true };
    };
    section.rows.forEach((row) => {
      add(row);
    });
    if (section.total) add(section.total, true);
    sheet.columns.forEach((column, i) => {
      column.width = i === 0 ? 36 : 18;
    });
  });
  const info = workbook.addWorksheet('Infos', { views: [{ rightToLeft: rtl }] });
  for (const row of [
    [report.title],
    [report.organization],
    [report.periodLabel],
    [report.currency],
    [report.generatedAt],
    [],
    ...report.notes.map((n) => [n]),
  ]) {
    info.addRow(row.map(sanitizeText));
  }
  info.getColumn(1).width = 90;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
