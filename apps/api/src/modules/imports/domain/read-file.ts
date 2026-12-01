import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { checkZip } from './zip-guard';

/** Valeur d'une cellule : texte, nombre (cellule numérique XLSX) ou vide. */
export type Cell = string | number | null;

export interface ParsedTable {
  headers: string[];
  rows: { rowNumber: number; cells: Cell[] }[];
}

export class FileReadError extends Error {
  constructor(
    readonly code: 'FILE_EMPTY' | 'FILE_UNREADABLE' | 'FILE_TOO_MANY_ROWS' | 'FILE_NO_HEADER',
    message: string,
  ) {
    super(message);
  }
}

/** XLSX = archive ZIP (« PK\x03\x04 »), quel que soit le nom du fichier. */
export function detectFormat(buffer: Buffer): 'CSV' | 'XLSX' {
  return buffer.length >= 4 && buffer.readUInt32LE(0) === 0x04034b50 ? 'XLSX' : 'CSV';
}

/**
 * Texte d'un CSV : UTF-8 (avec ou sans BOM) si l'encodage est valide, sinon Windows-1252,
 * encodage fréquent des exports bancaires et d'Excel en français.
 */
export function decodeText(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

const clean = (value: Cell): Cell => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value;
};
const isEmpty = (cells: readonly Cell[]) => cells.every((cell) => cell === null);

function toTable(rows: { rowNumber: number; cells: Cell[] }[], maxRows: number): ParsedTable {
  const nonEmpty = rows
    .map((row) => ({ rowNumber: row.rowNumber, cells: row.cells.map(clean) }))
    .filter((row) => !isEmpty(row.cells));
  const [header, ...data] = nonEmpty;
  if (!header) throw new FileReadError('FILE_EMPTY', 'Le fichier ne contient aucune ligne');
  if (data.length === 0)
    throw new FileReadError('FILE_NO_HEADER', 'Le fichier ne contient que des en-têtes');
  if (data.length > maxRows) {
    throw new FileReadError('FILE_TOO_MANY_ROWS', `Plus de ${String(maxRows)} lignes`);
  }
  const width = Math.max(header.cells.length, ...data.map((row) => row.cells.length));
  const headers = Array.from({ length: width }, (_, i) => {
    const value = header.cells[i];
    return value === null || value === undefined ? '' : String(value);
  });
  return {
    headers,
    rows: data.map((row) => ({
      rowNumber: row.rowNumber,
      cells: Array.from({ length: width }, (_, i) => row.cells[i] ?? null),
    })),
  };
}

export function readCsv(buffer: Buffer, maxRows: number): ParsedTable {
  const decoded = decodeText(buffer);
  // Marque d'ordre des octets (BOM) en tête des CSV enregistrés par Excel.
  const text = decoded.charCodeAt(0) === 0xfeff ? decoded.slice(1) : decoded;
  // Séparateur détecté automatiquement (« ; » fréquent en France et au Maroc, « , », tabulation).
  const result = Papa.parse<string[]>(text, {
    skipEmptyLines: false,
    delimitersToGuess: [';', ',', '\t', '|'],
  });
  if (result.data.length === 0) throw new FileReadError('FILE_EMPTY', 'Fichier vide');
  return toTable(
    result.data.map((cells, index) => ({ rowNumber: index + 1, cells })),
    maxRows,
  );
}

/** Première feuille du classeur. Les dates deviennent AAAA-MM-JJ ; les nombres restent des nombres. */
export async function readXlsx(buffer: Buffer, maxRows: number): Promise<ParsedTable> {
  // Refus avant décompression : une archive piégée épuiserait la mémoire du serveur.
  const violation = checkZip(buffer);
  if (violation) throw new FileReadError('FILE_UNREADABLE', `Classeur refusé (${violation})`);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new FileReadError('FILE_UNREADABLE', 'Classeur Excel illisible');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new FileReadError('FILE_EMPTY', 'Le classeur ne contient aucune feuille');
  if (sheet.actualRowCount > maxRows + 1) {
    throw new FileReadError('FILE_TOO_MANY_ROWS', `Plus de ${String(maxRows)} lignes`);
  }
  const rows: { rowNumber: number; cells: Cell[] }[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells: Cell[] = [];
    for (let col = 1; col <= sheet.columnCount; col++)
      cells.push(cellValue(row.getCell(col).value));
    rows.push({ rowNumber, cells });
  });
  return toTable(rows, maxRows);
}

function cellValue(value: ExcelJS.CellValue): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('result' in value) return cellValue(value.result);
    if ('richText' in value) return value.richText.map((part) => part.text).join('');
    if ('text' in value) return value.text;
    if ('error' in value) return null;
  }
  return null;
}
