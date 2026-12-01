import {
  type ImportColumns,
  type ImportDateFormat,
  type ImportMappingDto,
  type ImportRowError,
  type ImportRowWarning,
} from '@financepilot/contracts';
import {
  Decimal,
  MAX_ABSOLUTE_AMOUNT,
  MoneyError,
  parseAmount,
  RoundingMode,
  STORAGE_SCALE,
} from '@financepilot/money';
import { normalizeDescription } from '../../transactions/domain/dedup-hash';
import { type Cell } from './read-file';

const key = (text: string) => normalizeDescription(text);

// ---------------------------------------------------------------------------
// Association proposée
// ---------------------------------------------------------------------------

const SYNONYMS: Record<keyof ImportColumns, string[]> = {
  date: [
    'date',
    'date operation',
    'date d operation',
    'date de l operation',
    'date valeur',
    'jour',
    'تاريخ',
    'التاريخ',
  ],
  description: [
    'libelle',
    'libelle operation',
    'description',
    'designation',
    'operation',
    'motif',
    'label',
    'details',
    'البيان',
    'الوصف',
  ],
  amount: ['montant', 'amount', 'somme', 'valeur', 'montant mad', 'المبلغ'],
  debit: ['debit', 'debits', 'sortie', 'sorties', 'retrait', 'paiement', 'مدين'],
  credit: ['credit', 'credits', 'entree', 'entrees', 'versement', 'encaissement', 'دائن'],
  reference: ['reference', 'ref', 'n', 'no', 'numero', 'piece', 'n piece', 'المرجع'],
  category: ['categorie', 'category', 'rubrique', 'الفئة'],
  counterparty: [
    'tiers',
    'client',
    'fournisseur',
    'counterparty',
    'beneficiaire',
    'payee',
    'الطرف',
  ],
};

export function suggestMapping(
  headers: readonly string[],
  sample: readonly (readonly Cell[])[],
): Omit<ImportMappingDto, 'accountId'> {
  const normalized = headers.map(key);
  const used = new Set<number>();
  const find = (field: keyof ImportColumns): number | null => {
    const names = SYNONYMS[field];
    let index = normalized.findIndex((h, i) => !used.has(i) && names.includes(h));
    if (index < 0)
      index = normalized.findIndex(
        (h, i) => !used.has(i) && h !== '' && names.some((n) => n.length > 2 && h.startsWith(n)),
      );
    if (index < 0) return null;
    used.add(index);
    return index;
  };
  const date = find('date');
  const description = find('description');
  const debit = find('debit');
  const credit = find('credit');
  const amount = find('amount');
  const columns: ImportColumns = {
    date: date ?? 0,
    description: description ?? Math.min(1, headers.length - 1),
    amount,
    debit,
    credit,
    reference: find('reference'),
    category: find('category'),
    counterparty: find('counterparty'),
  };
  const values = (index: number | null | undefined) =>
    index === null || index === undefined ? [] : sample.map((row) => row[index] ?? null);
  return {
    columns,
    amountMode: amount === null && (debit !== null || credit !== null) ? 'debitCredit' : 'signed',
    dateFormat: detectDateFormat(values(columns.date)),
    decimalSeparator: detectDecimalSeparator([
      ...values(columns.amount),
      ...values(columns.debit),
      ...values(columns.credit),
    ]),
  };
}

export function detectDateFormat(values: readonly Cell[]): ImportDateFormat {
  const texts = values.filter((v): v is string => typeof v === 'string');
  if (texts.some((t) => /^\d{4}-\d{2}-\d{2}/.test(t))) return 'YYYY-MM-DD';
  const separator = texts.map((t) => /^\d{1,2}([/.-])\d{1,2}\1\d{2,4}$/.exec(t)?.[1]).find(Boolean);
  if (separator === '.') return 'DD.MM.YYYY';
  if (separator === '-') return 'DD-MM-YYYY';
  // Jour en premier par défaut (usage marocain et français), sauf preuve du contraire.
  const monthFirst = texts.some((t) => {
    const [a, b] = t.split('/').map(Number);
    return a !== undefined && b !== undefined && a <= 12 && b > 12;
  });
  return monthFirst ? 'MM/DD/YYYY' : 'DD/MM/YYYY';
}

export function detectDecimalSeparator(values: readonly Cell[]): ',' | '.' {
  let comma = 0;
  let dot = 0;
  for (const value of values) {
    if (typeof value !== 'string') continue;
    // Le dernier séparateur suivi de 1 ou 2 chiffres en fin de nombre est le séparateur décimal.
    const match = /([.,])\d{1,2}\)?-?$/.exec(value.trim());
    if (match?.[1] === ',') comma++;
    else if (match?.[1] === '.') dot++;
  }
  return dot > comma ? '.' : ',';
}

// ---------------------------------------------------------------------------
// Normalisation d'une ligne
// ---------------------------------------------------------------------------

const PATTERNS: Record<ImportDateFormat, RegExp> = {
  'DD/MM/YYYY': /^(?<d>\d{1,2})\/(?<m>\d{1,2})\/(?<y>\d{2}|\d{4})$/,
  'MM/DD/YYYY': /^(?<m>\d{1,2})\/(?<d>\d{1,2})\/(?<y>\d{2}|\d{4})$/,
  'YYYY-MM-DD': /^(?<y>\d{4})-(?<m>\d{1,2})-(?<d>\d{1,2})$/,
  'DD-MM-YYYY': /^(?<d>\d{1,2})-(?<m>\d{1,2})-(?<y>\d{2}|\d{4})$/,
  'DD.MM.YYYY': /^(?<d>\d{1,2})\.(?<m>\d{1,2})\.(?<y>\d{2}|\d{4})$/,
};

/** Date au format choisi, ou ISO (dates XLSX), ou numéro de série Excel. Null si invalide. */
export function parseDate(cell: Cell, format: ImportDateFormat): string | null {
  if (typeof cell === 'number') {
    // Numéro de série Excel (jours depuis le 30/12/1899), plage raisonnable 1955-2119.
    if (!Number.isInteger(cell) || cell < 20000 || cell > 80000) return null;
    return new Date(Date.UTC(1899, 11, 30 + cell)).toISOString().slice(0, 10);
  }
  if (cell === null) return null;
  const text = cell.replace(/\s.*$/, ''); // ignore une éventuelle heure
  const match = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? /^(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})$/.exec(text)
    : PATTERNS[format].exec(text);
  const groups = match?.groups;
  if (!groups?.y || !groups.m || !groups.d) return null;
  const year = groups.y.length === 2 ? 2000 + Number(groups.y) : Number(groups.y);
  const month = Number(groups.m);
  const day = Number(groups.d);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

/** Montant d'une cellule. Un nombre XLSX est arrondi à 4 décimales (bruit des flottants). */
export function parseCellAmount(
  cell: Cell,
  decimalSeparator: ',' | '.',
): Decimal | 'INVALID' | null {
  if (cell === null || (typeof cell === 'string' && cell.trim() === '')) return null;
  try {
    const value =
      typeof cell === 'number'
        ? new Decimal(cell).toDecimalPlaces(STORAGE_SCALE, RoundingMode.HALF_UP)
        : parseAmount(cell.replace(/[A-Za-z€$£؀-ۿ]+\.?/g, ''), { decimalSeparator });
    if (value.decimalPlaces() > STORAGE_SCALE || value.abs().greaterThan(MAX_ABSOLUTE_AMOUNT))
      return 'INVALID';
    return value;
  } catch (error) {
    if (error instanceof MoneyError) return 'INVALID';
    throw error;
  }
}

export interface Lookup {
  id: string;
  name: string;
}

export interface NormalizeContext {
  mapping: ImportMappingDto;
  openingBalanceDate: string;
  /** Catégories actives par nature, indexées par nom normalisé. */
  categories: { INCOME: Map<string, Lookup>; EXPENSE: Map<string, Lookup> };
  /** Tiers actifs par type, indexés par nom normalisé. */
  counterparties: { CUSTOMER: Map<string, Lookup>; SUPPLIER: Map<string, Lookup> };
}

export interface NormalizedRow {
  date: string;
  description: string;
  /** Montant positif, à l'échelle de stockage. */
  amount: string;
  direction: 'IN' | 'OUT';
  reference: string | null;
  category: Lookup | null;
  counterparty: Lookup | null;
}

export interface NormalizeResult {
  row: NormalizedRow | null;
  errors: ImportRowError[];
  warnings: ImportRowWarning[];
}

const text = (cell: Cell | undefined): string | null => {
  if (cell === null || cell === undefined) return null;
  const value = String(cell).replace(/\s+/g, ' ').trim();
  return value === '' ? null : value;
};
const at = (cells: readonly Cell[], index: number | null | undefined): Cell =>
  index === null || index === undefined ? null : (cells[index] ?? null);

/**
 * Vérifie et convertit une ligne selon l'association choisie. Une ligne avec au moins une erreur
 * n'est pas importée ; un avertissement signale une information ignorée (catégorie inconnue…).
 */
export function normalizeRow(cells: readonly Cell[], ctx: NormalizeContext): NormalizeResult {
  const { columns, dateFormat, decimalSeparator, amountMode } = ctx.mapping;
  const errors: ImportRowError[] = [];
  const warnings: ImportRowWarning[] = [];

  const dateCell = at(cells, columns.date);
  const date = parseDate(dateCell, dateFormat);
  if (dateCell === null) errors.push('DATE_MISSING');
  else if (!date) errors.push('DATE_INVALID');
  else if (date < ctx.openingBalanceDate) errors.push('DATE_BEFORE_OPENING_BALANCE');

  const description = text(at(cells, columns.description));
  if (!description) errors.push('DESCRIPTION_MISSING');
  else if (description.length > 255) errors.push('DESCRIPTION_TOO_LONG');

  let signed: Decimal | null = null;
  if (amountMode === 'signed') {
    const value = parseCellAmount(at(cells, columns.amount), decimalSeparator);
    if (value === null) errors.push('AMOUNT_MISSING');
    else if (value === 'INVALID') errors.push('AMOUNT_INVALID');
    else signed = value;
  } else {
    const debit = parseCellAmount(at(cells, columns.debit), decimalSeparator);
    const credit = parseCellAmount(at(cells, columns.credit), decimalSeparator);
    if (debit === 'INVALID' || credit === 'INVALID') errors.push('AMOUNT_INVALID');
    else {
      const hasDebit = debit !== null && !debit.isZero();
      const hasCredit = credit !== null && !credit.isZero();
      if (hasDebit && hasCredit) errors.push('AMOUNT_BOTH_SIDES');
      else if (hasDebit) signed = debit.abs().negated();
      else if (hasCredit) signed = credit.abs();
      else if (debit === null && credit === null) errors.push('AMOUNT_MISSING');
      else signed = new Decimal(0);
    }
  }
  if (signed?.isZero()) errors.push('AMOUNT_ZERO');

  const reference = text(at(cells, columns.reference));
  if (reference && reference.length > 100) errors.push('REFERENCE_TOO_LONG');

  if (errors.length > 0 || !date || !description || !signed) return { row: null, errors, warnings };

  const direction = signed.isNegative() ? 'OUT' : 'IN';
  const categoryName = text(at(cells, columns.category));
  const category = categoryName
    ? (ctx.categories[direction === 'IN' ? 'INCOME' : 'EXPENSE'].get(key(categoryName)) ?? null)
    : null;
  if (categoryName && !category) warnings.push('CATEGORY_NOT_FOUND');
  const partyName = text(at(cells, columns.counterparty));
  const counterparty = partyName
    ? (ctx.counterparties[direction === 'IN' ? 'CUSTOMER' : 'SUPPLIER'].get(key(partyName)) ?? null)
    : null;
  if (partyName && !counterparty) warnings.push('COUNTERPARTY_NOT_FOUND');

  return {
    row: {
      date,
      description,
      amount: signed.abs().toFixed(STORAGE_SCALE),
      direction,
      reference,
      category,
      counterparty,
    },
    errors,
    warnings,
  };
}

export { key as lookupKey };
