import ExcelJS from 'exceljs';

/** Cellule typée : le texte est protégé contre l'injection de formules, les montants restent des nombres. */
export type ExportCell =
  | { kind: 'text'; value: string | null }
  | { kind: 'amount'; value: string | null }
  | { kind: 'date'; value: string | null }
  | { kind: 'integer'; value: number | null };

export const text = (value: string | null | undefined): ExportCell => ({
  kind: 'text',
  value: value ?? null,
});
export const amount = (value: string | null | undefined): ExportCell => ({
  kind: 'amount',
  value: value ?? null,
});
export const date = (value: string | null | undefined): ExportCell => ({
  kind: 'date',
  value: value ?? null,
});
export const integer = (value: number | null | undefined): ExportCell => ({
  kind: 'integer',
  value: value ?? null,
});

export interface Sheet {
  name: string;
  headers: string[];
  rows: ExportCell[][];
  /** Informations ajoutées dans une feuille « Infos » (XLSX) : période, devise, date de génération… */
  info: [string, string][];
}

/**
 * Neutralise une valeur qui serait interprétée comme une formule par un tableur
 * (« =cmd… », « +… », « -… », « @… », tabulation, retour chariot) : préfixe « ' ».
 */
export function sanitizeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvField(value: string): string {
  return /[";\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * CSV pour Excel en français : séparateur « ; », UTF-8 avec BOM, fins de ligne CRLF.
 * Montants avec un point décimal et sans séparateur de milliers ; dates AAAA-MM-JJ.
 */
export function toCsv(sheet: Sheet): Buffer {
  const lines = [sheet.headers.map((h) => csvField(sanitizeText(h))).join(';')];
  for (const row of sheet.rows) {
    lines.push(
      row
        .map((cell) => {
          if (cell.value === null) return '';
          if (cell.kind === 'text') return csvField(sanitizeText(cell.value));
          return String(cell.value);
        })
        .join(';'),
    );
  }
  const bom = String.fromCharCode(0xfeff);
  return Buffer.from(`${bom}${lines.join('\r\n')}\r\n`, 'utf8');
}

/** Classeur XLSX : une feuille de données (nombres et dates typés) et une feuille d'informations. */
export async function toXlsx(sheet: Sheet, rtl: boolean): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinancePilot';
  const data = workbook.addWorksheet(sheet.name.slice(0, 31), {
    views: [{ rightToLeft: rtl, state: 'frozen', ySplit: 1 }],
  });
  data.addRow(sheet.headers.map(sanitizeText)).font = { bold: true };
  for (const row of sheet.rows) {
    data.addRow(
      row.map((cell) => {
        if (cell.value === null) return null;
        switch (cell.kind) {
          case 'text':
            return sanitizeText(cell.value);
          // Affichage tableur uniquement : la valeur exacte reste dans le CSV et dans l'application.
          case 'amount':
            return Number(cell.value);
          case 'date':
            return new Date(`${cell.value}T00:00:00Z`);
          case 'integer':
            return cell.value;
        }
      }),
    );
  }
  sheet.rows[0]?.forEach((cell, index) => {
    const column = data.getColumn(index + 1);
    if (cell.kind === 'amount') column.numFmt = '#,##0.00';
    if (cell.kind === 'date') column.numFmt = 'dd/mm/yyyy';
  });
  data.columns.forEach((column, index) => {
    column.width = Math.min(48, Math.max(12, (sheet.headers[index]?.length ?? 10) + 4));
  });
  const info = workbook.addWorksheet('Infos', { views: [{ rightToLeft: rtl }] });
  for (const [label, value] of sheet.info) info.addRow([sanitizeText(label), sanitizeText(value)]);
  info.getColumn(1).width = 28;
  info.getColumn(2).width = 48;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
