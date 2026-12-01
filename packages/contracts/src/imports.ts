import { z } from 'zod';
import { MAX_PAGE_SIZE } from './schemas.js';

// ---------------------------------------------------------------------------
// Import de transactions CSV / XLSX (CDC §4.13)
// ---------------------------------------------------------------------------

/** Taille maximale d'un fichier importé (octets) et nombre maximal de lignes. */
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

export const IMPORT_FORMATS = ['CSV', 'XLSX'] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];

export const IMPORT_STATUSES = ['PARSED', 'PREVIEWED', 'COMPLETED', 'CANCELLED'] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

/** Champs FinancePilot auxquels une colonne du fichier peut être associée. */
export const IMPORT_FIELDS = [
  'date',
  'description',
  'amount',
  'debit',
  'credit',
  'reference',
  'category',
  'counterparty',
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_DATE_FORMATS = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD-MM-YYYY',
  'DD.MM.YYYY',
] as const;
export type ImportDateFormat = (typeof IMPORT_DATE_FORMATS)[number];

/** `signed` : une colonne montant, négatif = sortie. `debitCredit` : deux colonnes. */
export const IMPORT_AMOUNT_MODES = ['signed', 'debitCredit'] as const;
export type ImportAmountMode = (typeof IMPORT_AMOUNT_MODES)[number];

const column = z.number().int().min(0).max(199);
const optionalColumn = column.nullable().optional();

export const importColumnsSchema = z.object({
  date: column,
  description: column,
  amount: optionalColumn,
  debit: optionalColumn,
  credit: optionalColumn,
  reference: optionalColumn,
  category: optionalColumn,
  counterparty: optionalColumn,
});
export type ImportColumns = z.infer<typeof importColumnsSchema>;

export const importMappingSchema = z
  .object({
    accountId: z.uuid(),
    columns: importColumnsSchema,
    dateFormat: z.enum(IMPORT_DATE_FORMATS),
    decimalSeparator: z.enum([',', '.']),
    amountMode: z.enum(IMPORT_AMOUNT_MODES),
  })
  .refine((m) => m.amountMode !== 'signed' || (m.columns.amount ?? null) !== null, {
    path: ['columns', 'amount'],
    error: 'Associez la colonne du montant',
  })
  .refine(
    (m) =>
      m.amountMode !== 'debitCredit' ||
      (m.columns.debit ?? null) !== null ||
      (m.columns.credit ?? null) !== null,
    { path: ['columns', 'debit'], error: 'Associez au moins la colonne débit ou crédit' },
  );
export type ImportMappingInput = z.input<typeof importMappingSchema>;

/** Erreurs bloquantes d'une ligne (elle ne sera pas importée). */
export const IMPORT_ROW_ERRORS = [
  'DATE_MISSING',
  'DATE_INVALID',
  'DATE_BEFORE_OPENING_BALANCE',
  'DESCRIPTION_MISSING',
  'DESCRIPTION_TOO_LONG',
  'AMOUNT_MISSING',
  'AMOUNT_INVALID',
  'AMOUNT_ZERO',
  'AMOUNT_BOTH_SIDES',
  'REFERENCE_TOO_LONG',
] as const;
export type ImportRowError = (typeof IMPORT_ROW_ERRORS)[number];

/** Avertissements : la ligne est importée, l'information est ignorée. */
export const IMPORT_ROW_WARNINGS = ['CATEGORY_NOT_FOUND', 'COUNTERPARTY_NOT_FOUND'] as const;
export type ImportRowWarning = (typeof IMPORT_ROW_WARNINGS)[number];

export const IMPORT_ROW_FILTERS = ['all', 'valid', 'invalid', 'duplicates'] as const;
export type ImportRowFilter = (typeof IMPORT_ROW_FILTERS)[number];

export const importRowsQuerySchema = z.object({
  filter: z.enum(IMPORT_ROW_FILTERS).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(50),
});

export const updateImportRowSchema = z.object({ decision: z.enum(['IMPORT', 'SKIP']) });

export interface ImportSummaryDto {
  /** Lignes sans erreur (doublons compris). */
  valid: number;
  invalid: number;
  duplicates: number;
  /** Lignes valides dont la décision est « importer ». */
  toImport: number;
  imported: number;
}

export interface ImportMappingDto {
  accountId: string;
  columns: ImportColumns;
  dateFormat: ImportDateFormat;
  decimalSeparator: ',' | '.';
  amountMode: ImportAmountMode;
}

export interface ImportBatchDto {
  id: string;
  fileName: string;
  format: ImportFormat;
  status: ImportStatus;
  headers: string[];
  rowCount: number;
  account: { id: string; name: string; currency: string } | null;
  mapping: ImportMappingDto | null;
  /** Association proposée d'après les en-têtes et les premières valeurs. */
  suggestion: Omit<ImportMappingDto, 'accountId'>;
  /** Premières lignes brutes, pour l'aide à l'association. */
  sample: (string | null)[][];
  summary: ImportSummaryDto | null;
  createdAt: string;
  completedAt: string | null;
}

export interface ImportRowDto {
  id: string;
  rowNumber: number;
  raw: (string | null)[];
  normalized: {
    date: string;
    description: string;
    amount: string;
    direction: 'IN' | 'OUT';
    reference: string | null;
    category: string | null;
    counterparty: string | null;
  } | null;
  errors: ImportRowError[];
  warnings: ImportRowWarning[];
  duplicate: { transactionId: string | null; row: number | null } | null;
  decision: 'IMPORT' | 'SKIP';
  transactionId: string | null;
}

export interface ImportRowListDto {
  data: ImportRowDto[];
  meta: { page: number; pageSize: number; total: number };
}

// ---------------------------------------------------------------------------
// Exports CSV / XLSX
// ---------------------------------------------------------------------------

export const EXPORT_FORMATS = ['csv', 'xlsx'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const EXPORT_LOCALES = ['fr', 'en', 'ar'] as const;
export type ExportLocale = (typeof EXPORT_LOCALES)[number];

export const exportOptionsSchema = z.object({
  format: z.enum(EXPORT_FORMATS).default('csv'),
  locale: z.enum(EXPORT_LOCALES).default('fr'),
});
